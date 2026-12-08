import { NextResponse } from "next/server";
import {
  getItemById,
  getMatchById,
  getVerificationByMatchAndClaimant,
} from "@/lib/firebase/db";
import { isDemoPersonaId } from "@/lib/auth/demoUsers";
import { getOptionalFirebaseUser } from "@/lib/firebase/serverAuth";

export const runtime = "nodejs";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getOptionalFirebaseUser(req);
    const { id } = await context.params;
    const url = new URL(req.url);
    const requestedClaimantId = url.searchParams.get("claimantId") || "";

    const match = await getMatchById(id);
    if (!match) {
      return NextResponse.json({ error: "Match not found." }, { status: 404 });
    }

    const [lostItem, foundItem, verification] = await Promise.all([
      getItemById(match.lostItemId),
      getItemById(match.foundItemId),
      match.lostReporterId === (user?.uid || requestedClaimantId) &&
      (Boolean(user) || isDemoPersonaId(requestedClaimantId))
        ? getVerificationByMatchAndClaimant(
            match.id,
            user?.uid || requestedClaimantId
          )
        : Promise.resolve(null),
    ]);

    return NextResponse.json({
      match,
      lostItem,
      foundItem,
      verification,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load match details.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
