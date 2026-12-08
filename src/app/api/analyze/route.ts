import { NextResponse } from "next/server";
import { previewImageWithVisionAgent } from "@/agents/orchestrator";
import { validateImageUpload } from "@/lib/imageStore";
import type { ReportType } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const type = (formData.get("type") as ReportType) || "lost";
    const title = (formData.get("title") as string) || "";
    const description = (formData.get("description") as string) || "";
    const campusZone = (formData.get("campusZone") as string) || "";
    const imageFile = formData.get("image");

    let imageBase64: string | undefined;
    let imageMimeType: string | undefined;

    if (imageFile instanceof File && imageFile.size > 0) {
      const arrayBuffer = await imageFile.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      validateImageUpload(imageFile.type, buffer.byteLength);
      imageBase64 = buffer.toString("base64");
      imageMimeType = imageFile.type.toLowerCase();
    } else if (!title.trim() && !description.trim()) {
      return NextResponse.json(
        { error: "Upload an image or enter a description first." },
        { status: 400 }
      );
    }

    const result = await previewImageWithVisionAgent({
      type,
      title,
      description,
      campusZone,
      imageBase64,
      imageMimeType,
    });

    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to analyze item.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
