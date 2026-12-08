import fs from "node:fs/promises";
import { NextResponse } from "next/server";
import {
  getMimeFromFilename,
  resolveSafeImagePath,
} from "@/lib/imageStore";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  const fullPath = resolveSafeImagePath(filename);
  if (!fullPath) {
    return NextResponse.json({ error: "Invalid image path." }, { status: 400 });
  }

  try {
    const fileBuffer = await fs.readFile(fullPath);
    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": getMimeFromFilename(filename),
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "Image not found." }, { status: 404 });
  }
}
