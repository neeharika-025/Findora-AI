import { readImageAsBase64 } from "@/lib/imageStore";
import type { ItemReport } from "@/lib/types";
import { runStructuredAgent, type MultimodalPart } from "./geminiClient";

export interface MatchEvaluation {
  candidateId: string;
  score: number;
  confidenceLevel: "high" | "medium" | "low";
  matchingClues: string[];
  discrepancies: string[];
  reasoning: string;
}

const MATCHER_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    matches: {
      type: "array",
      items: {
        type: "object",
        properties: {
          candidateId: { type: "string" },
          score: { type: "number" },
          confidenceLevel: {
            type: "string",
            enum: ["high", "medium", "low"],
          },
          matchingClues: {
            type: "array",
            items: { type: "string" },
          },
          discrepancies: {
            type: "array",
            items: { type: "string" },
          },
          reasoning: { type: "string" },
        },
        required: [
          "candidateId",
          "score",
          "confidenceLevel",
          "matchingClues",
          "discrepancies",
          "reasoning",
        ],
      },
    },
  },
  required: ["matches"],
};

function prefilterCandidates(
  target: ItemReport,
  candidates: ItemReport[]
): ItemReport[] {
  const targetTokens = new Set(
    [
      target.title,
      target.description,
      target.aiProfile.category,
      target.aiProfile.itemName,
      target.aiProfile.brandOrModel,
      ...target.aiProfile.primaryColors,
      ...target.aiProfile.visualTags,
    ]
      .join(" ")
      .toLowerCase()
      .split(/\W+/)
      .filter((t) => t.length > 2)
  );

  const scored = candidates
    .filter((c) => c.status !== "resolved" && c.id !== target.id)
    .map((c) => {
      let heuristic = 0;
      if (c.aiProfile.category === target.aiProfile.category) heuristic += 5;
      if (c.campusZone === target.campusZone) heuristic += 2;
      const candText = [
        c.title,
        c.description,
        c.aiProfile.itemName,
        c.aiProfile.brandOrModel,
        ...c.aiProfile.primaryColors,
        ...c.aiProfile.visualTags,
      ]
        .join(" ")
        .toLowerCase();
      for (const token of targetTokens) {
        if (candText.includes(token)) heuristic += 1;
      }
      return { candidate: c, heuristic };
    })
    .sort((a, b) => b.heuristic - a.heuristic)
    .slice(0, 5)
    .map((x) => x.candidate);

  return scored;
}

function summarizeItemForMatcher(item: ItemReport): Record<string, unknown> {
  return {
    id: item.id,
    type: item.type,
    title: item.title,
    description: item.description,
    campusZone: item.campusZone,
    eventTime: item.eventTime,
    aiProfile: item.aiProfile,
    hasImage: Boolean(item.imagePath),
  };
}

export async function runDetectiveMatcher(
  newItem: ItemReport,
  oppositeItems: ItemReport[],
  newItemImage?: { data: string; mimeType: string } | null
): Promise<MatchEvaluation[]> {
  const candidates = prefilterCandidates(newItem, oppositeItems);
  if (candidates.length === 0) {
    return [];
  }

  const systemInstruction = [
    "You are the Detective Matcher Agent for Findora AI, a campus Lost & Found system.",
    "Compare the NEW item report against the CANDIDATE opposite-type reports (Lost vs Found).",
    "Evaluate visual similarity (if images are provided), item category, brand/model, colors, condition, campus zone proximity, and event timing.",
    "Score each candidate from 0 to 100. Only return matches with score >= 55.",
    "Be honest about discrepancies (e.g., color mismatch or incompatible brand). Do not fabricate clues.",
  ].join(" ");

  const input: MultimodalPart[] = [
    {
      type: "text",
      text: [
        "NEW REPORT:",
        JSON.stringify(summarizeItemForMatcher(newItem), null, 2),
        "",
        "CANDIDATE REPORTS:",
        JSON.stringify(
          candidates.map((c) => summarizeItemForMatcher(c)),
          null,
          2
        ),
      ].join("\n"),
    },
  ];

  if (newItemImage) {
    input.push({
      type: "text",
      text: `Image for NEW REPORT (${newItem.id}):`,
    });
    input.push({
      type: "image",
      data: newItemImage.data,
      mime_type: newItemImage.mimeType,
    });
  }

  for (const cand of candidates.slice(0, 3)) {
    const img = await readImageAsBase64(cand.imagePath);
    if (img) {
      input.push({
        type: "text",
        text: `Image for CANDIDATE (${cand.id}):`,
      });
      input.push({
        type: "image",
        data: img.data,
        mime_type: img.mimeType,
      });
    }
  }

  const result = await runStructuredAgent<{ matches: MatchEvaluation[] }>({
    systemInstruction,
    input,
    schema: MATCHER_SCHEMA,
  });

  const validCandidateIds = new Set(candidates.map((c) => c.id));
  return (result.matches ?? [])
    .filter((m) => validCandidateIds.has(m.candidateId) && m.score >= 55)
    .sort((a, b) => b.score - a.score);
}
