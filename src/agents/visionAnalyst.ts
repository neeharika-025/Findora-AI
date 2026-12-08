import { ITEM_CATEGORIES, type ReportType, type VisionProfile } from "@/lib/types";
import { runStructuredAgent, type MultimodalPart } from "./geminiClient";

const VISION_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    category: {
      type: "string",
      enum: [...ITEM_CATEGORIES],
    },
    itemName: { type: "string" },
    primaryColors: {
      type: "array",
      items: { type: "string" },
    },
    brandOrModel: { type: "string" },
    visibleCondition: { type: "string" },
    visualTags: {
      type: "array",
      items: { type: "string" },
    },
    publicSummary: { type: "string" },
  },
  required: [
    "category",
    "itemName",
    "primaryColors",
    "brandOrModel",
    "visibleCondition",
    "visualTags",
    "publicSummary",
  ],
};

interface AnalyzeInput {
  type: ReportType;
  title?: string;
  description?: string;
  campusZone?: string;
  imageBase64?: string;
  imageMimeType?: string;
}

export async function runVisionAnalyst({
  type,
  title,
  description,
  campusZone,
  imageBase64,
  imageMimeType,
}: AnalyzeInput): Promise<VisionProfile> {
  const systemInstruction = [
    "You are the Vision Analyst Agent for Findora AI, a campus Lost & Found system.",
    "Your job is to extract accurate, strictly observable public attributes from an uploaded item or pet photo and/or student note.",
    "STRICT RULE: Do NOT invent, guess, or fabricate hidden identifying details, serial numbers, names, or unseen contents.",
    "Only report what is directly visible in the image or explicitly stated in the public note.",
    "If a brand or model is not clearly visible or stated, set brandOrModel to 'Unknown'.",
    "Keep publicSummary concise (1-2 factual sentences) and suitable for a public Lost & Found feed.",
  ].join(" ");

  const promptText = [
    `Report type: ${type.toUpperCase()}`,
    title ? `Student title: ${title}` : "",
    description ? `Public description: ${description}` : "",
    campusZone ? `Campus zone: ${campusZone}` : "",
    "Extract the structured VisionProfile JSON.",
  ]
    .filter(Boolean)
    .join("\n");

  const input: MultimodalPart[] = [{ type: "text", text: promptText }];
  if (imageBase64 && imageMimeType) {
    input.push({
      type: "image",
      data: imageBase64,
      mime_type: imageMimeType,
    });
  }

  return runStructuredAgent<VisionProfile>({
    systemInstruction,
    input,
    schema: VISION_SCHEMA,
  });
}
