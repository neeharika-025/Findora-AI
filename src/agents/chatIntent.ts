import { runStructuredAgent } from "./geminiClient";
import type { ItemReport, MatchRecord } from "@/lib/types";

export type ChatIntentName =
  | "count"
  | "list"
  | "status"
  | "date"
  | "updates"
  | "found_match"
  | "general";

export interface ChatIntent {
  intent: ChatIntentName;
  reportType: "lost" | "found" | "all";
  itemQuery: string;
}

const CHAT_INTENT_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    intent: {
      type: "string",
      enum: [
        "count",
        "list",
        "status",
        "date",
        "updates",
        "found_match",
        "general",
      ],
    },
    reportType: {
      type: "string",
      enum: ["lost", "found", "all"],
    },
    itemQuery: { type: "string" },
  },
  required: ["intent", "reportType", "itemQuery"],
};

export async function classifySubmissionQuestion(params: {
  userMessages: string[];
  items: ItemReport[];
  matches: MatchRecord[];
}): Promise<ChatIntent> {
  const systemInstruction = [
    "You are a query classifier for Findora AI, not an answering assistant.",
    "Classify the user's latest question about their own lost-and-found reports.",
    "Return only the requested JSON fields; do not answer or invent facts.",
    "Use count for quantity questions, list for requests to show reports, status for a named report's current state, date for when a report was submitted, updates for general update questions, and found_match for whether a lost item has a possible or verified found match.",
    "Use reportType lost or found when specified, otherwise all.",
    "Set itemQuery to only the identifying item words, such as 'blue backpack' or 'wallet'; leave it empty when the question asks about all reports or no item is identified.",
    "Only the private report summaries below are available to this user.",
  ].join(" ");

  const input = JSON.stringify({
    recentUserQuestions: params.userMessages,
    myReports: params.items.slice(0, 60).map((item) => ({
      title: item.title,
      type: item.type,
      category: item.aiProfile?.category,
      location: item.campusZone,
      submittedAt: item.createdAt,
      status: item.status,
    })),
    myMatchUpdates: params.matches.slice(0, 60).map((match) => ({
      lostTitle: match.lostItemTitle,
      foundTitle: match.foundItemTitle,
      status: match.status,
      score: match.score,
      createdAt: match.createdAt,
    })),
  });

  const result = await runStructuredAgent<unknown>({
    systemInstruction,
    input,
    schema: CHAT_INTENT_SCHEMA,
    maxRetries: 3,
    timeoutMs: 12_000,
  });

  if (!result || typeof result !== "object") {
    throw new Error("The assistant returned an invalid response. Please try again.");
  }

  const candidate = result as Record<string, unknown>;
  const intents: ChatIntentName[] = [
    "count",
    "list",
    "status",
    "date",
    "updates",
    "found_match",
    "general",
  ];
  const reportTypes: ChatIntent["reportType"][] = ["lost", "found", "all"];

  if (
    typeof candidate.intent !== "string" ||
    !intents.includes(candidate.intent as ChatIntentName) ||
    typeof candidate.reportType !== "string" ||
    !reportTypes.includes(candidate.reportType as ChatIntent["reportType"]) ||
    typeof candidate.itemQuery !== "string" ||
    candidate.itemQuery.length > 200
  ) {
    throw new Error("The assistant returned an invalid response. Please try again.");
  }

  return {
    intent: candidate.intent as ChatIntentName,
    reportType: candidate.reportType as ChatIntent["reportType"],
    itemQuery: candidate.itemQuery,
  };
}
