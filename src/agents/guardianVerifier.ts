import type {
  ChallengeAnswer,
  ChallengeQuestion,
  ItemReport,
  ItemSecret,
} from "@/lib/types";
import { runStructuredAgent } from "./geminiClient";

const CHALLENGE_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    questions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          question: { type: "string" },
          purpose: { type: "string" },
        },
        required: ["id", "question", "purpose"],
      },
    },
  },
  required: ["questions"],
};

const EVALUATION_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    verdict: {
      type: "string",
      enum: ["verified", "needs_review", "rejected"],
    },
    confidence: { type: "number" },
    reasoning: { type: "string" },
  },
  required: ["verdict", "confidence", "reasoning"],
};

export async function generateVerificationChallenge({
  lostItem,
  foundItem,
  finderSecret,
}: {
  lostItem: ItemReport;
  foundItem: ItemReport;
  finderSecret: ItemSecret | null;
}): Promise<{ questions: ChallengeQuestion[]; usedFinderSecret: boolean }> {
  const hasSecret = Boolean(finderSecret?.privateDetails?.trim());

  const systemInstruction = [
    "You are the Guardian Verifier Agent for Findora AI.",
    "Generate 2 or 3 clear, fair ownership verification questions for a student claiming a found item.",
    hasSecret
      ? "Base your questions strictly on the FINDER'S CONFIDENTIAL DETAILS below so only the true owner would know the answers. NEVER reveal or hint at the confidential answers inside the question text."
      : "No confidential finder details were entered, so generate 2-3 corroborating questions about where/when the item was lost, unique personal wear, or contents—without inventing hidden image details.",
  ].join(" ");

  const prompt = [
    `LOST REPORT: ${lostItem.title} | ${lostItem.description} | Zone: ${lostItem.campusZone} | Time: ${lostItem.eventTime}`,
    `FOUND REPORT: ${foundItem.title} | ${foundItem.description} | Zone: ${foundItem.campusZone} | Time: ${foundItem.eventTime}`,
    hasSecret
      ? `FINDER CONFIDENTIAL DETAILS (DO NOT LEAK): ${finderSecret!.privateDetails}`
      : "FINDER CONFIDENTIAL DETAILS: None provided.",
    "Return 2-3 JSON questions with ids q1, q2, q3.",
  ].join("\n");

  const result = await runStructuredAgent<{ questions: ChallengeQuestion[] }>({
    systemInstruction,
    input: prompt,
    schema: CHALLENGE_SCHEMA,
  });

  return {
    questions: (result.questions ?? []).slice(0, 3),
    usedFinderSecret: hasSecret,
  };
}

export async function evaluateVerificationClaim({
  lostItem,
  foundItem,
  finderSecret,
  questions,
  answers,
}: {
  lostItem: ItemReport;
  foundItem: ItemReport;
  finderSecret: ItemSecret | null;
  questions: ChallengeQuestion[];
  answers: ChallengeAnswer[];
}): Promise<{
  verdict: "verified" | "needs_review" | "rejected";
  confidence: number;
  reasoning: string;
}> {
  const hasSecret = Boolean(finderSecret?.privateDetails?.trim());

  const systemInstruction = [
    "You are the Guardian Verifier Agent for Findora AI.",
    "Evaluate the claimant's answers to determine whether they are the true owner of the found item.",
    "Compare answers against the finder's confidential details (if provided) and the lost/found report context.",
    "Return verdict='verified' only when the claimant demonstrates clear, specific ownership knowledge.",
    "Return verdict='needs_review' if answers are plausible or partially accurate when no confidential details exist.",
    "Return verdict='rejected' if answers clearly contradict the confidential details or are vague/generic.",
    "Never reveal the exact confidential details in the reasoning when rejecting or requesting review.",
  ].join(" ");

  const qaPairs = questions.map((q) => {
    const ans = answers.find((a) => a.questionId === q.id)?.answer ?? "(no answer)";
    return `Q (${q.id}): ${q.question}\nA: ${ans}`;
  });

  const prompt = [
    `LOST ITEM: ${lostItem.title} (${lostItem.description})`,
    `FOUND ITEM: ${foundItem.title} (${foundItem.description})`,
    hasSecret
      ? `CONFIDENTIAL FINDER GROUND TRUTH: ${finderSecret!.privateDetails}`
      : "CONFIDENTIAL FINDER GROUND TRUTH: None provided.",
    "",
    "CLAIMANT Q&A:",
    ...qaPairs,
  ].join("\n");

  return runStructuredAgent<{
    verdict: "verified" | "needs_review" | "rejected";
    confidence: number;
    reasoning: string;
  }>({
    systemInstruction,
    input: prompt,
    schema: EVALUATION_SCHEMA,
  });
}
