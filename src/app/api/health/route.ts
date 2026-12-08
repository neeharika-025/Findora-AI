import { NextResponse } from "next/server";
import { isGeminiConfigured } from "@/agents/geminiClient";
import { isFirebaseConfigured } from "@/lib/firebase/client";

export async function GET() {
  return NextResponse.json({
    geminiConfigured: isGeminiConfigured(),
    firebaseConfigured: isFirebaseConfigured(),
  });
}
