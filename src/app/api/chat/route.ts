import { NextResponse } from "next/server";
import { classifySubmissionQuestion } from "@/agents/chatIntent";
import type { ItemReport, MatchRecord } from "@/lib/types";
import {
  listItems,
  listMatchesForItemIds,
} from "@/lib/firebase/db";
import {
  AuthenticationError,
  requireFirebaseUser,
} from "@/lib/firebase/serverAuth";
import {
  GeminiUnavailableError,
} from "@/agents/geminiClient";
import { getSimpleConversationReply } from "@/lib/chat/simpleReplies";

export const runtime = "nodejs";

const GEMINI_UNAVAILABLE_MESSAGE =
  "I'm temporarily unable to process your request. Please try again in a moment.";

interface ChatMessageInput {
  role: "user" | "assistant";
  content: string;
}

class ChatRequestError extends Error {
  readonly status = 400;
}

function isChatMessage(value: unknown): value is ChatMessageInput {
  if (!value || typeof value !== "object") return false;
  const message = value as Record<string, unknown>;
  return (
    (message.role === "user" || message.role === "assistant") &&
    typeof message.content === "string"
  );
}

function getUserQuestions(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 20) {
    throw new ChatRequestError("Send a short conversation and try again.");
  }

  const messages = value.filter(isChatMessage);
  const userQuestions = messages
    .filter((message) => message.role === "user")
    .map((message) => message.content.trim())
    .filter(Boolean);

  if (userQuestions.length === 0) {
    throw new ChatRequestError("Type a question to get started.");
  }
  if (userQuestions.some((question) => question.length > 1200)) {
    throw new ChatRequestError("Please keep each message under 1,200 characters.");
  }

  return userQuestions.slice(-6);
}

function getReportTypeItems(
  items: ItemReport[],
  reportType: "lost" | "found" | "all"
): ItemReport[] {
  return reportType === "all"
    ? items
    : items.filter((item) => item.type === reportType);
}

const QUERY_STOP_WORDS = new Set(
  "a an and anyone are about all any did do does for found get have how i in is it item items me my of on report reports show status tell the there to update updates was what when where which who with lost submitted submit".split(
    " "
  )
);

function getQueryTokens(query: string): string[] {
  return [
    ...new Set(
      query
        .toLowerCase()
        .match(/[a-z0-9]+/g)
        ?.filter((token) => token.length > 1 && !QUERY_STOP_WORDS.has(token)) ??
        []
    ),
  ];
}

function findTargetItems(
  items: ItemReport[],
  query: string
): { matches: ItemReport[]; ambiguous: boolean } {
  if (!query.trim()) {
    return { matches: items, ambiguous: items.length > 1 };
  }

  const tokens = getQueryTokens(query);
  if (tokens.length === 0) {
    return { matches: items, ambiguous: items.length > 1 };
  }

  const scored = items
    .map((item) => {
      const searchableText = [
        item.title,
        item.description,
        item.aiProfile?.category,
        item.aiProfile?.brandOrModel,
        item.campusZone,
        ...(item.aiProfile?.primaryColors ?? []),
        ...(item.aiProfile?.visualTags ?? []),
      ]
        .join(" ")
        .toLowerCase();
      const score =
        tokens.filter((token) => searchableText.includes(token)).length +
        (searchableText.includes(query.toLowerCase()) ? 2 : 0);
      return { item, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) return { matches: [], ambiguous: false };
  const bestScore = scored[0].score;
  const bestMatches = scored
    .filter((entry) => entry.score === bestScore)
    .map((entry) => entry.item);

  return {
    matches: bestMatches,
    ambiguous: bestMatches.length > 1,
  };
}

function statusLabel(status: ItemReport["status"]): string {
  if (status === "matched") return "Potential Match Found";
  if (status === "resolved") return "Resolved";
  return "Searching";
}

function getMatchUpdates(item: ItemReport, matches: MatchRecord[]): string[] {
  return matches
    .filter(
      (match) =>
        match.lostItemId === item.id || match.foundItemId === item.id
    )
    .map((match) => {
      const otherTitle =
        match.lostItemId === item.id
          ? match.foundItemTitle
          : match.lostItemTitle;

      if (match.status === "verified") {
        return `The match with “${otherTitle}” has been verified.`;
      }
      if (match.status === "verifying") {
        return `A possible match with “${otherTitle}” is awaiting ownership verification.`;
      }
      if (match.status === "rejected") {
        return `A possible match with “${otherTitle}” was not verified.`;
      }
      return `There is a possible match with “${otherTitle}” (${match.score}% match score), but it is not confirmed.`;
    });
}

function formatReportLine(item: ItemReport, matches: MatchRecord[]): string {
  const updates = getMatchUpdates(item, matches);
  const itemType = item.type === "lost" ? "Lost" : "Found";
  const updateText =
    updates.length > 0
      ? ` ${updates[0]}`
      : " No possible match is recorded yet.";
  return `• ${itemType} item report for ${item.title}: ${statusLabel(
    item.status
  )}.${updateText}`;
}

function formatSubmittedAt(item: ItemReport): string {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(item.createdAt));
}

function buildReply(params: {
  intent: Awaited<ReturnType<typeof classifySubmissionQuestion>>;
  userQuestions: string[];
  items: ItemReport[];
  matches: MatchRecord[];
}): string {
  const { intent, userQuestions, items, matches } = params;
  const selectedItems = getReportTypeItems(items, intent.reportType);

  if (intent.intent === "general") {
    return "I can check your report status, submission dates, possible matches, and counts. Try asking about a specific item or your recent reports.";
  }

  if (intent.intent === "count") {
    const reportLabel =
      intent.reportType === "all"
        ? selectedItems.length === 1
          ? "lost or found report"
          : "lost and found reports"
        : `${intent.reportType} item ${
            selectedItems.length === 1 ? "report" : "reports"
          }`;
    return `You have submitted ${selectedItems.length} ${reportLabel} on this account.`;
  }

  if (intent.intent === "list" || intent.intent === "updates") {
    if (selectedItems.length === 0) {
      return `I don’t see any ${
        intent.reportType === "all" ? "" : `${intent.reportType} `
      }submissions on this account yet.`;
    }

    const heading =
      intent.intent === "updates"
        ? "Here are the latest statuses I have for your reports:"
        : `Here are your ${
            intent.reportType === "all"
              ? ""
              : `${intent.reportType} item `
          }reports:`;
    return [
      heading,
      ...selectedItems.slice(0, 10).map((item) => formatReportLine(item, matches)),
      ...(selectedItems.length > 10
        ? [`And ${selectedItems.length - 10} more.`]
        : []),
    ].join("\n");
  }

  if (selectedItems.length === 0) {
    return `I don’t see any ${
      intent.reportType === "all" ? "" : `${intent.reportType} `
    }submissions on this account yet.`;
  }

  const query =
    intent.itemQuery ||
    (intent.intent === "status" ||
    intent.intent === "date" ||
    intent.intent === "found_match"
      ? userQuestions.join(" ")
      : "");
  const { matches: targetItems, ambiguous } = findTargetItems(
    selectedItems,
    query
  );

  if (targetItems.length === 0) {
    return "I couldn’t find a matching item among your submissions. Try the item name, category, or color.";
  }
  if (ambiguous) {
    return `I found a few reports that could match. Which one do you mean: ${targetItems
      .slice(0, 5)
      .map((item) => `“${item.title}”`)
      .join(", ")}?`;
  }

  const item = targetItems[0];
  if (intent.intent === "date") {
    return `You submitted “${item.title}” on ${formatSubmittedAt(item)} UTC.`;
  }

  const updates = getMatchUpdates(item, matches);
  if (intent.intent === "found_match") {
    if (updates.length === 0) {
      return `I don’t see a possible found match recorded for “${item.title}” yet. Its current status is marked as ${statusLabel(item.status)}.`;
    }
    return `For “${item.title}”: ${updates.join(" ")}`;
  }

  return `Your ${item.type} item report for ${item.title} is currently marked as ${statusLabel(
    item.status
  )}.${updates.length > 0 ? ` ${updates.join(" ")}` : ""}`;
}

export async function POST(request: Request) {
  try {
    const user = await requireFirebaseUser(request);
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ChatRequestError("Send your question as a valid chat message.");
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new ChatRequestError("Send your question as a valid chat message.");
    }
    const userQuestions = getUserQuestions(
      (body as Record<string, unknown>).messages
    );
    const simpleReply = getSimpleConversationReply(
      userQuestions[userQuestions.length - 1]
    );
    if (simpleReply) return NextResponse.json({ reply: simpleReply });

    const items = await listItems({ reporterId: user.uid });
    const matches = await listMatchesForItemIds(items.map((item) => item.id));

    if (items.length === 0) {
      return NextResponse.json({
        reply:
          "You haven’t submitted any lost or found reports on this account yet. Once you post one, I can help track its status and updates.",
      });
    }

    const intent = await classifySubmissionQuestion({
      userMessages: userQuestions,
      items,
      matches,
    });
    const reply = buildReply({ intent, userQuestions, items, matches });
    return NextResponse.json({ reply });
  } catch (error) {
    if (error instanceof GeminiUnavailableError) {
      return NextResponse.json(
        { error: GEMINI_UNAVAILABLE_MESSAGE, code: "GEMINI_UNAVAILABLE" },
        { status: 503 }
      );
    }
    if (error instanceof AuthenticationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof ChatRequestError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Chat API failed to process a request.", error);
    return NextResponse.json(
      { error: "I couldn't access your submissions right now. Please try again." },
      { status: 500 }
    );
  }
}
