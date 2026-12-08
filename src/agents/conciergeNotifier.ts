import { runStructuredAgent } from "./geminiClient";

const NOTIFICATION_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    title: { type: "string" },
    message: { type: "string" },
  },
  required: ["title", "message"],
};

export async function composeNotification(context: {
  eventType: "match_found" | "verification_update";
  recipientRole: "lost_reporter" | "finder";
  itemTitle: string;
  score?: number;
  topClues?: string[];
  verdict?: "verified" | "needs_review" | "rejected";
}): Promise<{ title: string; message: string }> {
  const systemInstruction = [
    "You are the Concierge Notifier Agent for Findora AI.",
    "Draft a short, friendly, privacy-safe campus notification (title <= 60 chars, message <= 160 chars).",
    "Never include confidential verification secrets or unverified personal contact info.",
  ].join(" ");

  const prompt = JSON.stringify(context);

  return runStructuredAgent<{ title: string; message: string }>({
    systemInstruction,
    input: prompt,
    schema: NOTIFICATION_SCHEMA,
  });
}
