import crypto from "node:crypto";
import {
  getItemById,
  getItemSecret,
  getMatchById,
  getVerificationByMatchAndClaimant,
  listItems,
  saveItemReport,
  saveItemSecret,
  saveMatchRecord,
  saveNotification,
  saveVerification,
  updateItemStatus,
  updateMatchStatus,
} from "@/lib/firebase/db";
import type {
  AgentTraceStep,
  ChallengeAnswer,
  ItemReport,
  MatchRecord,
  ReportType,
  VerificationRecord,
  VisionProfile,
} from "@/lib/types";
import { runVisionAnalyst } from "./visionAnalyst";
import { runDetectiveMatcher } from "./detectiveMatcher";
import {
  evaluateVerificationClaim,
  generateVerificationChallenge,
} from "./guardianVerifier";
import { composeNotification } from "./conciergeNotifier";

export interface CreateReportPayload {
  type: ReportType;
  reporterId: string;
  reporterName: string;
  reporterEmail: string;
  title: string;
  description: string;
  campusZone: string;
  eventTime: string;
  imagePath: string | null;
  imageMimeType: string | null;
  imageBase64?: string;
  privateDetails?: string;
  contactInfo?: string;
  pickupLocation?: string;
  precomputedVision?: VisionProfile;
}

export async function previewImageWithVisionAgent(params: {
  type: ReportType;
  title?: string;
  description?: string;
  campusZone?: string;
  imageBase64?: string;
  imageMimeType?: string;
}): Promise<{ profile: VisionProfile; trace: AgentTraceStep }> {
  const start = Date.now();
  const profile = await runVisionAnalyst(params);
  return {
    profile,
    trace: {
      agent: "Vision Analyst",
      status: "completed",
      summary: `Identified ${profile.category}: ${profile.itemName}`,
      durationMs: Date.now() - start,
    },
  };
}

export async function processNewReport(payload: CreateReportPayload): Promise<{
  item: ItemReport;
  matches: MatchRecord[];
  trace: AgentTraceStep[];
}> {
  const trace: AgentTraceStep[] = [];
  const itemId = crypto.randomUUID();
  const now = Date.now();

  // 1. Vision Analyst Agent (strictly observable traits)
  const visionStart = Date.now();
  const aiProfile =
    payload.precomputedVision ??
    (await runVisionAnalyst({
      type: payload.type,
      title: payload.title,
      description: payload.description,
      campusZone: payload.campusZone,
      imageBase64: payload.imageBase64,
      imageMimeType: payload.imageMimeType ?? undefined,
    }));

  trace.push({
    agent: "Vision Analyst",
    status: "completed",
    summary: `Analyzed item as "${aiProfile.itemName}" (${aiProfile.category})`,
    durationMs: Date.now() - visionStart,
  });

  const cleanSecret = payload.privateDetails?.trim() ?? "";
  const hasConfidentialDetails =
    payload.type === "found" && cleanSecret.length > 0;

  const item: ItemReport = {
    id: itemId,
    type: payload.type,
    reporterId: payload.reporterId,
    reporterName: payload.reporterName,
    reporterEmail: payload.reporterEmail,
    title: payload.title.trim() || aiProfile.itemName,
    description: payload.description.trim() || aiProfile.publicSummary,
    campusZone: payload.campusZone,
    eventTime: payload.eventTime || new Date(now).toISOString().slice(0, 16),
    imagePath: payload.imagePath,
    imageMimeType: payload.imageMimeType,
    hasConfidentialDetails,
    status: "open",
    aiProfile,
    createdAt: now,
  };

  await saveItemReport(item);

  // Store finder confidential verification details & pickup contact separately
  if (payload.type === "found") {
    await saveItemSecret({
      itemId,
      finderId: payload.reporterId,
      privateDetails: cleanSecret,
      contactInfo: payload.contactInfo?.trim() || payload.reporterEmail,
      pickupLocation:
        payload.pickupLocation?.trim() || `${payload.campusZone} Help Desk`,
      createdAt: now,
    });
  }

  // 2. Detective Matcher Agent
  const matchStart = Date.now();
  const oppositeType: ReportType = payload.type === "lost" ? "found" : "lost";
  const oppositeItems = await listItems({ type: oppositeType });

  const evaluations = await runDetectiveMatcher(
    item,
    oppositeItems,
    payload.imageBase64 && payload.imageMimeType
      ? { data: payload.imageBase64, mimeType: payload.imageMimeType }
      : null
  );

  const createdMatches: MatchRecord[] = [];
  for (const ev of evaluations) {
    const candidate = oppositeItems.find((c) => c.id === ev.candidateId);
    if (!candidate) continue;

    const lostItem = item.type === "lost" ? item : candidate;
    const foundItem = item.type === "found" ? item : candidate;

    const match: MatchRecord = {
      id: crypto.randomUUID(),
      lostItemId: lostItem.id,
      foundItemId: foundItem.id,
      lostItemTitle: lostItem.title,
      foundItemTitle: foundItem.title,
      lostReporterId: lostItem.reporterId,
      foundReporterId: foundItem.reporterId,
      score: Math.round(ev.score),
      confidenceLevel: ev.confidenceLevel,
      matchingClues: ev.matchingClues,
      discrepancies: ev.discrepancies,
      reasoning: ev.reasoning,
      status: "pending",
      createdAt: Date.now(),
    };

    await saveMatchRecord(match);
    createdMatches.push(match);
  }

  if (createdMatches.length > 0) {
    await updateItemStatus(item.id, "matched");
    item.status = "matched";
  }

  trace.push({
    agent: "Detective Matcher",
    status: "completed",
    summary:
      createdMatches.length > 0
        ? `Found ${createdMatches.length} potential match(es) (top score ${createdMatches[0].score}%)`
        : `Checked ${oppositeItems.length} ${oppositeType} item(s); no high-confidence match yet`,
    durationMs: Date.now() - matchStart,
  });

  // 3. Concierge Notifier Agent
  const notifyStart = Date.now();
  if (createdMatches.length > 0) {
    const topMatch = createdMatches[0];
    const lostNote = await composeNotification({
      eventType: "match_found",
      recipientRole: "lost_reporter",
      itemTitle: topMatch.lostItemTitle,
      score: topMatch.score,
      topClues: topMatch.matchingClues.slice(0, 2),
    });

    await saveNotification({
      id: crypto.randomUUID(),
      userId: topMatch.lostReporterId,
      title: lostNote.title,
      message: lostNote.message,
      type: "match_found",
      matchId: topMatch.id,
      read: false,
      createdAt: Date.now(),
    });

    const foundNote = await composeNotification({
      eventType: "match_found",
      recipientRole: "finder",
      itemTitle: topMatch.foundItemTitle,
      score: topMatch.score,
      topClues: topMatch.matchingClues.slice(0, 2),
    });

    await saveNotification({
      id: crypto.randomUUID(),
      userId: topMatch.foundReporterId,
      title: foundNote.title,
      message: foundNote.message,
      type: "match_found",
      matchId: topMatch.id,
      read: false,
      createdAt: Date.now(),
    });

    trace.push({
      agent: "Concierge Notifier",
      status: "completed",
      summary: "Sent privacy-safe match alerts to both students",
      durationMs: Date.now() - notifyStart,
    });
  } else {
    trace.push({
      agent: "Concierge Notifier",
      status: "skipped",
      summary: "No match threshold reached; queued for future reports",
      durationMs: Date.now() - notifyStart,
    });
  }

  return { item, matches: createdMatches, trace };
}

export async function startVerificationChallenge(params: {
  matchId: string;
  claimantId: string;
  claimantName: string;
}): Promise<{ verification: VerificationRecord; trace: AgentTraceStep }> {
  const start = Date.now();
  const existing = await getVerificationByMatchAndClaimant(
    params.matchId,
    params.claimantId
  );
  if (existing) {
    return {
      verification: existing,
      trace: {
        agent: "Guardian Verifier",
        status: "completed",
        summary: "Loaded existing ownership challenge",
        durationMs: Date.now() - start,
      },
    };
  }

  const match = await getMatchById(params.matchId);
  if (!match) {
    throw new Error("Match not found.");
  }

  const [lostItem, foundItem, finderSecret] = await Promise.all([
    getItemById(match.lostItemId),
    getItemById(match.foundItemId),
    getItemSecret(match.foundItemId),
  ]);

  if (!lostItem || !foundItem) {
    throw new Error("Matched item records could not be loaded.");
  }

  const { questions, usedFinderSecret } = await generateVerificationChallenge({
    lostItem,
    foundItem,
    finderSecret,
  });

  const now = Date.now();
  const verification: VerificationRecord = {
    id: crypto.randomUUID(),
    matchId: match.id,
    claimantId: params.claimantId,
    claimantName: params.claimantName,
    questions,
    usedFinderSecret,
    unlockedContact: null,
    createdAt: now,
    updatedAt: now,
  };

  await saveVerification(verification);
  await updateMatchStatus(match.id, "verifying");

  return {
    verification,
    trace: {
      agent: "Guardian Verifier",
      status: "completed",
      summary: usedFinderSecret
        ? "Generated challenge from confidential finder notes"
        : "Generated corroborating context challenge",
      durationMs: Date.now() - start,
    },
  };
}

export async function submitVerificationClaim(params: {
  matchId: string;
  claimantId: string;
  answers: ChallengeAnswer[];
}): Promise<{ verification: VerificationRecord; trace: AgentTraceStep[] }> {
  const trace: AgentTraceStep[] = [];
  const start = Date.now();

  const existing = await getVerificationByMatchAndClaimant(
    params.matchId,
    params.claimantId
  );
  if (!existing) {
    throw new Error("Verification challenge not started yet.");
  }

  const match = await getMatchById(params.matchId);
  if (!match) {
    throw new Error("Match not found.");
  }

  const [lostItem, foundItem, finderSecret] = await Promise.all([
    getItemById(match.lostItemId),
    getItemById(match.foundItemId),
    getItemSecret(match.foundItemId),
  ]);

  if (!lostItem || !foundItem) {
    throw new Error("Matched item records could not be loaded.");
  }

  const evaluation = await evaluateVerificationClaim({
    lostItem,
    foundItem,
    finderSecret,
    questions: existing.questions,
    answers: params.answers,
  });

  const unlockedContact =
    evaluation.verdict === "verified" && finderSecret
      ? {
          contactInfo: finderSecret.contactInfo,
          pickupLocation: finderSecret.pickupLocation,
        }
      : null;

  const updated: VerificationRecord = {
    ...existing,
    answers: params.answers,
    verdict: evaluation.verdict,
    confidence: Math.round(evaluation.confidence),
    reasoning: evaluation.reasoning,
    unlockedContact,
    updatedAt: Date.now(),
  };

  await saveVerification(updated);

  if (evaluation.verdict === "verified") {
    await updateMatchStatus(match.id, "verified");
    await Promise.all([
      updateItemStatus(lostItem.id, "resolved"),
      updateItemStatus(foundItem.id, "resolved"),
    ]);
  } else if (evaluation.verdict === "rejected") {
    await updateMatchStatus(match.id, "rejected");
  }

  trace.push({
    agent: "Guardian Verifier",
    status: "completed",
    summary: `Verdict: ${evaluation.verdict} (${updated.confidence}% confidence)`,
    durationMs: Date.now() - start,
  });

  // Notify finder + claimant via Concierge Notifier
  const notifyStart = Date.now();
  const finderNote = await composeNotification({
    eventType: "verification_update",
    recipientRole: "finder",
    itemTitle: foundItem.title,
    verdict: evaluation.verdict,
  });

  await saveNotification({
    id: crypto.randomUUID(),
    userId: foundItem.reporterId,
    title: finderNote.title,
    message: finderNote.message,
    type: "verification_update",
    matchId: match.id,
    read: false,
    createdAt: Date.now(),
  });

  const claimantNote = await composeNotification({
    eventType: "verification_update",
    recipientRole: "lost_reporter",
    itemTitle: lostItem.title,
    verdict: evaluation.verdict,
  });

  await saveNotification({
    id: crypto.randomUUID(),
    userId: params.claimantId,
    title: claimantNote.title,
    message: claimantNote.message,
    type: "verification_update",
    matchId: match.id,
    read: false,
    createdAt: Date.now(),
  });

  trace.push({
    agent: "Concierge Notifier",
    status: "completed",
    summary: "Sent verification status notifications",
    durationMs: Date.now() - notifyStart,
  });

  return { verification: updated, trace };
}
