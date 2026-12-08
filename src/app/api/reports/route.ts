import { NextResponse } from "next/server";
import { processNewReport } from "@/agents/orchestrator";
import { listItems, listMatches } from "@/lib/firebase/db";
import { saveUploadedImage } from "@/lib/imageStore";
import type { ReportType, VisionProfile } from "@/lib/types";
import { isDemoPersonaId } from "@/lib/auth/demoUsers";
import {
  AuthenticationError,
  getOptionalFirebaseUser,
} from "@/lib/firebase/serverAuth";

export const runtime = "nodejs";

export async function GET() {
  try {
    const [items, matches] = await Promise.all([listItems(), listMatches()]);
    return NextResponse.json({ items, matches });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load reports.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const authenticatedUser = await getOptionalFirebaseUser(req);
    const formData = await req.formData();
    const requestedReporterId = formData.get("reporterId");
    if (
      !authenticatedUser &&
      typeof requestedReporterId === "string" &&
      !isDemoPersonaId(requestedReporterId)
    ) {
      return NextResponse.json(
        { error: "Sign in with Google to submit reports to your account." },
        { status: 401 }
      );
    }
    const type = ((formData.get("type") as string) === "found"
      ? "found"
      : "lost") as ReportType;
    const reporterId =
      authenticatedUser?.uid ||
      (typeof requestedReporterId === "string" ? requestedReporterId : "") ||
      "demo-alex";
    const reporterName =
      authenticatedUser?.name ||
      (formData.get("reporterName") as string) ||
      "Campus Student";
    const reporterEmail =
      authenticatedUser?.email ||
      (formData.get("reporterEmail") as string) ||
      "student@campus.edu";
    const title = (formData.get("title") as string) || "";
    const description = (formData.get("description") as string) || "";
    const campusZone = (formData.get("campusZone") as string) || "Main Library";
    const eventTime = (formData.get("eventTime") as string) || "";
    const privateDetails = (formData.get("privateDetails") as string) || "";
    const contactInfo = (formData.get("contactInfo") as string) || "";
    const pickupLocation = (formData.get("pickupLocation") as string) || "";
    const precomputedVisionRaw = formData.get("precomputedVision") as
      | string
      | null;
    const imageFile = formData.get("image");

    let imagePath: string | null = null;
    let imageMimeType: string | null = null;
    let imageBase64: string | undefined;

    if (imageFile instanceof File && imageFile.size > 0) {
      const arrayBuffer = await imageFile.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const saved = await saveUploadedImage(buffer, imageFile.type);
      imagePath = saved.imagePath;
      imageMimeType = saved.mimeType;
      imageBase64 = buffer.toString("base64");
    } else if (!title.trim() && !description.trim()) {
      return NextResponse.json(
        { error: "Please provide an item photo or a title/description." },
        { status: 400 }
      );
    }

    let precomputedVision: VisionProfile | undefined;
    if (precomputedVisionRaw) {
      try {
        precomputedVision = JSON.parse(precomputedVisionRaw) as VisionProfile;
      } catch {
        precomputedVision = undefined;
      }
    }

    const result = await processNewReport({
      type,
      reporterId,
      reporterName,
      reporterEmail,
      title,
      description,
      campusZone,
      eventTime,
      imagePath,
      imageMimeType,
      imageBase64,
      privateDetails,
      contactInfo,
      pickupLocation,
      precomputedVision,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to submit report.";
    const status = err instanceof AuthenticationError ? err.status : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
