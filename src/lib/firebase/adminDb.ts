import "server-only";

import type {
  AppNotification,
  ItemReport,
  ItemSecret,
  MatchRecord,
  ReportType,
  VerificationRecord,
} from "@/lib/types";
import { getAdminDb, isFirebaseAdminConfigured } from "./admin";

const COLLECTIONS = {
  items: "items",
  itemSecrets: "itemSecrets",
  matches: "matches",
  verifications: "verifications",
  notifications: "notifications",
} as const;

export function checkDbReady(): void {
  if (!isFirebaseAdminConfigured()) {
    throw new Error(
      "Firebase Admin credentials are missing. Add the server credentials to .env.local."
    );
  }
}

export async function saveItemReport(item: ItemReport): Promise<void> {
  checkDbReady();
  await getAdminDb().collection(COLLECTIONS.items).doc(item.id).set(item);
}

export async function getItemById(itemId: string): Promise<ItemReport | null> {
  checkDbReady();
  const snap = await getAdminDb().collection(COLLECTIONS.items).doc(itemId).get();
  return snap.exists ? (snap.data() as ItemReport) : null;
}

export async function listItems(filter?: {
  type?: ReportType;
  status?: ItemReport["status"];
  reporterId?: string;
}): Promise<ItemReport[]> {
  checkDbReady();
  const itemsCollection = getAdminDb().collection(COLLECTIONS.items);
  const snapshot = filter?.reporterId
    ? await itemsCollection.where("reporterId", "==", filter.reporterId).get()
    : await itemsCollection.get();
  let items = snapshot.docs.map((document) => document.data() as ItemReport);

  if (filter?.type) items = items.filter((item) => item.type === filter.type);
  if (filter?.status) {
    items = items.filter((item) => item.status === filter.status);
  }
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

export async function updateItemStatus(
  itemId: string,
  status: ItemReport["status"]
): Promise<void> {
  checkDbReady();
  await getAdminDb()
    .collection(COLLECTIONS.items)
    .doc(itemId)
    .update({ status });
}

export async function saveItemSecret(secret: ItemSecret): Promise<void> {
  checkDbReady();
  await getAdminDb()
    .collection(COLLECTIONS.itemSecrets)
    .doc(secret.itemId)
    .set(secret);
}

export async function getItemSecret(itemId: string): Promise<ItemSecret | null> {
  checkDbReady();
  const snap = await getAdminDb()
    .collection(COLLECTIONS.itemSecrets)
    .doc(itemId)
    .get();
  return snap.exists ? (snap.data() as ItemSecret) : null;
}

export async function saveMatchRecord(match: MatchRecord): Promise<void> {
  checkDbReady();
  await getAdminDb().collection(COLLECTIONS.matches).doc(match.id).set(match);
}

export async function getMatchById(matchId: string): Promise<MatchRecord | null> {
  checkDbReady();
  const snap = await getAdminDb()
    .collection(COLLECTIONS.matches)
    .doc(matchId)
    .get();
  return snap.exists ? (snap.data() as MatchRecord) : null;
}

export async function listMatches(): Promise<MatchRecord[]> {
  checkDbReady();
  const snapshot = await getAdminDb().collection(COLLECTIONS.matches).get();
  return snapshot.docs
    .map((document) => document.data() as MatchRecord)
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function listMatchesForItemIds(
  itemIds: string[]
): Promise<MatchRecord[]> {
  checkDbReady();
  if (itemIds.length === 0) return [];

  const db = getAdminDb();
  const foundMatches = new Map<string, MatchRecord>();
  const chunks: string[][] = [];
  for (let index = 0; index < itemIds.length; index += 30) {
    chunks.push(itemIds.slice(index, index + 30));
  }

  for (const chunk of chunks) {
    const [lostMatches, foundMatchesSnapshot] = await Promise.all([
      db
        .collection(COLLECTIONS.matches)
        .where("lostItemId", "in", chunk)
        .get(),
      db
        .collection(COLLECTIONS.matches)
        .where("foundItemId", "in", chunk)
        .get(),
    ]);

    for (const document of [...lostMatches.docs, ...foundMatchesSnapshot.docs]) {
      foundMatches.set(document.id, document.data() as MatchRecord);
    }
  }

  return [...foundMatches.values()].sort((a, b) => b.createdAt - a.createdAt);
}

export async function updateMatchStatus(
  matchId: string,
  status: MatchRecord["status"]
): Promise<void> {
  checkDbReady();
  await getAdminDb()
    .collection(COLLECTIONS.matches)
    .doc(matchId)
    .update({ status });
}

export async function saveVerification(
  verification: VerificationRecord
): Promise<void> {
  checkDbReady();
  await getAdminDb()
    .collection(COLLECTIONS.verifications)
    .doc(verification.id)
    .set(verification);
}

export async function getVerificationByMatchAndClaimant(
  matchId: string,
  claimantId: string
): Promise<VerificationRecord | null> {
  checkDbReady();
  const snapshot = await getAdminDb()
    .collection(COLLECTIONS.verifications)
    .where("matchId", "==", matchId)
    .get();

  return (
    snapshot.docs
      .map((document) => document.data() as VerificationRecord)
      .filter((verification) => verification.claimantId === claimantId)
      .sort((a, b) => b.createdAt - a.createdAt)[0] ?? null
  );
}

export async function saveNotification(
  notification: AppNotification
): Promise<void> {
  checkDbReady();
  await getAdminDb()
    .collection(COLLECTIONS.notifications)
    .doc(notification.id)
    .set(notification);
}

export async function listNotificationsForUser(
  userId: string
): Promise<AppNotification[]> {
  checkDbReady();
  const snapshot = await getAdminDb()
    .collection(COLLECTIONS.notifications)
    .where("userId", "==", userId)
    .get();
  return snapshot.docs
    .map((document) => document.data() as AppNotification)
    .sort((a, b) => b.createdAt - a.createdAt);
}
