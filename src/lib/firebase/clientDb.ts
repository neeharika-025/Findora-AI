"use client";

import { doc, updateDoc } from "firebase/firestore";
import { getDb } from "./client";

export async function markNotificationRead(
  notificationId: string
): Promise<void> {
  await updateDoc(doc(getDb(), "notifications", notificationId), {
    read: true,
  });
}
