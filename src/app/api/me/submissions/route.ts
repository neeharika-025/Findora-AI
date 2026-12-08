import { NextResponse } from "next/server";
import {
  listItems,
  listMatchesForItemIds,
} from "@/lib/firebase/db";
import { AuthenticationError, requireFirebaseUser } from "@/lib/firebase/serverAuth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const user = await requireFirebaseUser(request);
    const items = await listItems({ reporterId: user.uid });
    const matches = await listMatchesForItemIds(items.map((item) => item.id));

    return NextResponse.json({
      items,
      matches: matches.map(
        ({
          id,
          lostItemId,
          foundItemId,
          lostItemTitle,
          foundItemTitle,
          score,
          confidenceLevel,
          matchingClues,
          discrepancies,
          reasoning,
          status,
          createdAt,
        }) => ({
          id,
          lostItemId,
          foundItemId,
          lostItemTitle,
          foundItemTitle,
          score,
          confidenceLevel,
          matchingClues,
          discrepancies,
          reasoning,
          status,
          createdAt,
        })
      ),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load your submissions.";
    const status = error instanceof AuthenticationError ? error.status : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
