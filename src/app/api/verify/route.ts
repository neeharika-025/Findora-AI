import { NextResponse } from "next/server";
import { getMatchById } from "@/lib/firebase/db";
import {
  startVerificationChallenge,
  submitVerificationClaim,
} from "@/agents/orchestrator";
import { isDemoPersonaId } from "@/lib/auth/demoUsers";
import {
  AuthenticationError,
  getOptionalFirebaseUser,
} from "@/lib/firebase/serverAuth";
import type { ChallengeAnswer } from "@/lib/types";

export const runtime = "nodejs";

function isChallengeAnswer(value: unknown): value is ChallengeAnswer {
  if (!value || typeof value !== "object") return false;
  const answer = value as Record<string, unknown>;
  return (
    typeof answer.questionId === "string" &&
    typeof answer.answer === "string" &&
    answer.answer.length <= 1000
  );
}

export async function POST(req: Request) {
  try {
    const user = await getOptionalFirebaseUser(req);
    let value: unknown;
    try {
      value = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid verification request." }, { status: 400 });
    }
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return NextResponse.json({ error: "Invalid verification request." }, { status: 400 });
    }
    const body = value as Record<string, unknown>;

    if (typeof body.matchId !== "string" || !body.matchId) {
      return NextResponse.json(
        { error: "matchId is required." },
        { status: 400 }
      );
    }

    const requestedClaimantId =
      typeof body.claimantId === "string" ? body.claimantId : "";
    if (!user && !isDemoPersonaId(requestedClaimantId)) {
      return NextResponse.json(
        { error: "Sign in with Google to verify ownership." },
        { status: 401 }
      );
    }
    const claimantId = user?.uid || requestedClaimantId;
    const match = await getMatchById(body.matchId);
    if (!match) {
      return NextResponse.json({ error: "Match not found." }, { status: 404 });
    }
    if (match.lostReporterId !== claimantId) {
      return NextResponse.json(
        { error: "Only the owner of the lost-item report can verify this match." },
        { status: 403 }
      );
    }

    if (body.action === "start") {
      const result = await startVerificationChallenge({
        matchId: match.id,
        claimantId,
        claimantName:
          user?.name ||
          (typeof body.claimantName === "string"
            ? body.claimantName.slice(0, 120)
            : "Campus Student"),
      });
      return NextResponse.json(result);
    }

    if (body.action === "submit") {
      let answers: ChallengeAnswer[] = [];
      if (body.answers !== undefined) {
        if (!Array.isArray(body.answers) || body.answers.length > 10) {
          return NextResponse.json(
            { error: "Invalid verification answers." },
            { status: 400 }
          );
        }
        answers = body.answers.filter(isChallengeAnswer);
        if (answers.length !== body.answers.length) {
          return NextResponse.json(
            { error: "Invalid verification answers." },
            { status: 400 }
          );
        }
      }
      const result = await submitVerificationClaim({
        matchId: match.id,
        claimantId,
        answers,
      });
      return NextResponse.json(result);
    }

    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Verification request failed.";
    const status = err instanceof AuthenticationError ? err.status : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
