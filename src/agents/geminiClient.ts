import { GoogleGenAI } from "@google/genai";

export const GEMINI_MODEL = "gemini-4-hydrogen";
const FALLBACK_MODELS = ["gemini-4-hydrogen", "gemini-3.5-flash-lite"] as const;

let cachedClient: GoogleGenAI | null = null;

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && !key.includes("your_gemini_api_key"));
}

export function getGeminiClient(): GoogleGenAI {
  if (!isGeminiConfigured()) {
    throw new Error(
      "GEMINI_API_KEY is missing. Add your Google AI Studio API key to .env.local."
    );
  }
  if (!cachedClient) {
    // Interactions API multimodal image inputs require v1beta.
    cachedClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: "v1beta",
    });
  }
  return cachedClient;
}

export type MultimodalPart =
  | { type: "text"; text: string }
  | { type: "image"; data: string; mime_type: string };

interface StructuredAgentCall {
  systemInstruction: string;
  input: string | MultimodalPart[];
  schema: Record<string, unknown>;
  maxRetries?: number;
  timeoutMs?: number;
}

export class GeminiUnavailableError extends Error {
  constructor() {
    super("Gemini is temporarily unavailable after retrying.");
    this.name = "GeminiUnavailableError";
  }
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

function isRetryableModelError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const error = err as {
    status?: number | string;
    statusCode?: number | string;
    name?: string;
    message?: string;
    code?: string;
  };
  const status = Number(error.status ?? error.statusCode);
  if ([408, 429, 500, 502, 503, 504].includes(status)) {
    return true;
  }
  if (
    error.name === "RequestTimeoutError" ||
    error.name === "APIConnectionError"
  ) {
    return true;
  }
  const msg = `${error.message ?? ""} ${error.code ?? ""}`.toLowerCase();
  return (
    msg.includes("high demand") ||
    msg.includes("service_unavailable") ||
    msg.includes("rate limit") ||
    msg.includes("503") ||
    msg.includes("429") ||
    msg.includes("timed out") ||
    msg.includes("timeout") ||
    msg.includes("econnreset") ||
    msg.includes("network error")
  );
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export async function runStructuredAgent<T>({
  systemInstruction,
  input,
  schema,
  maxRetries = 0,
  timeoutMs,
}: StructuredAgentCall): Promise<T> {
  const client = getGeminiClient();
  let lastError: unknown;
  const retryLimit = Math.max(0, Math.floor(maxRetries));
  const attemptCount =
    retryLimit > 0 ? retryLimit + 1 : FALLBACK_MODELS.length;

  for (let attempt = 0; attempt < attemptCount; attempt += 1) {
    const model =
      retryLimit > 0
        ? FALLBACK_MODELS[attempt % FALLBACK_MODELS.length]
        : FALLBACK_MODELS[attempt];
    try {
      const interaction = await client.interactions.create(
        {
          model,
          system_instruction: systemInstruction,
          input,
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema,
          },
        },
        {
          retries: { strategy: "none" },
          timeout_ms: timeoutMs,
        }
      );

      const text = interaction.output_text;
      if (!text) {
        throw new Error(`Gemini model ${model} returned an empty response.`);
      }

      return JSON.parse(stripJsonFences(text)) as T;
    } catch (err) {
      lastError = err;
      if (!isRetryableModelError(err)) {
        throw err;
      }
      if (attempt === attemptCount - 1) {
        if (retryLimit > 0) throw new GeminiUnavailableError();
        break;
      }
      if (retryLimit > 0) {
        await wait(500 * 2 ** attempt);
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Gemini API call failed across fallback models.");
}
