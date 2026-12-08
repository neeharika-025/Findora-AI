export type ReportType = "lost" | "found";
export type ItemStatus = "open" | "matched" | "resolved";

export const CAMPUS_ZONES = [
  "Main Library",
  "Engineering Block",
  "Student Union",
  "Cafeteria",
  "Science Complex",
  "Sports Complex",
  "Hostels / Dorms",
  "Parking / Transit",
  "Other",
] as const;

export const ITEM_CATEGORIES = [
  "Electronics",
  "Pets",
  "Documents",
  "Water Bottle / Flask",
  "ID / Wallet / Cards",
  "Keys",
  "Bag / Backpack",
  "Accessories / Glasses",
  "Books / Stationery",
  "Apparel",
  "Other",
] as const;

export interface VisionProfile {
  category: string;
  itemName: string;
  primaryColors: string[];
  brandOrModel: string;
  visibleCondition: string;
  visualTags: string[];
  publicSummary: string;
}

export interface ItemReport {
  id: string;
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
  hasConfidentialDetails: boolean;
  status: ItemStatus;
  aiProfile: VisionProfile;
  createdAt: number;
}

/**
 * Stored separately from public `items` in Firestore (`itemSecrets`).
 * Read only by server-side API routes during ownership verification.
 */
export interface ItemSecret {
  itemId: string;
  finderId: string;
  privateDetails: string;
  contactInfo: string;
  pickupLocation: string;
  createdAt: number;
}

export interface MatchRecord {
  id: string;
  lostItemId: string;
  foundItemId: string;
  lostItemTitle: string;
  foundItemTitle: string;
  lostReporterId: string;
  foundReporterId: string;
  score: number;
  confidenceLevel: "high" | "medium" | "low";
  matchingClues: string[];
  discrepancies: string[];
  reasoning: string;
  status: "pending" | "verifying" | "verified" | "rejected";
  createdAt: number;
}

export interface ChallengeQuestion {
  id: string;
  question: string;
  purpose: string;
}

export interface ChallengeAnswer {
  questionId: string;
  answer: string;
}

export interface VerificationRecord {
  id: string;
  matchId: string;
  claimantId: string;
  claimantName: string;
  questions: ChallengeQuestion[];
  answers?: ChallengeAnswer[];
  verdict?: "verified" | "needs_review" | "rejected";
  confidence?: number;
  reasoning?: string;
  usedFinderSecret: boolean;
  unlockedContact?: {
    contactInfo: string;
    pickupLocation: string;
  } | null;
  createdAt: number;
  updatedAt: number;
}

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: "match_found" | "verification_update" | "info";
  matchId?: string;
  read: boolean;
  createdAt: number;
}

export interface AgentTraceStep {
  agent:
    | "Vision Analyst"
    | "Detective Matcher"
    | "Guardian Verifier"
    | "Concierge Notifier";
  status: "completed" | "skipped" | "error";
  summary: string;
  durationMs: number;
}
