import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

const UPLOADS_DIR = path.join(process.cwd(), "uploads");

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

const EXT_TO_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

const SAFE_FILENAME_RE = /^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp|gif)$/;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB

export async function ensureUploadsDir(): Promise<void> {
  await fs.mkdir(UPLOADS_DIR, { recursive: true });
}

export function validateImageUpload(
  mimeType: string,
  byteLength: number
): string {
  const normalizedMime = mimeType.toLowerCase();
  const ext = ALLOWED_MIME_TO_EXT[normalizedMime];
  if (!ext) {
    throw new Error(
      "Unsupported image format. Please upload a JPG, PNG, WebP, or GIF image."
    );
  }
  if (byteLength === 0) {
    throw new Error("Uploaded image file is empty.");
  }
  if (byteLength > MAX_IMAGE_BYTES) {
    throw new Error("Image file exceeds the 8 MB limit.");
  }
  return ext;
}

export async function saveUploadedImage(
  buffer: Buffer,
  mimeType: string
): Promise<{ filename: string; imagePath: string; mimeType: string }> {
  const ext = validateImageUpload(mimeType, buffer.byteLength);
  await ensureUploadsDir();

  const filename = `${crypto.randomUUID()}.${ext}`;
  const fullPath = path.join(UPLOADS_DIR, filename);
  await fs.writeFile(fullPath, buffer);

  return {
    filename,
    imagePath: `/api/images/${filename}`,
    mimeType: mimeType.toLowerCase(),
  };
}

export function resolveSafeImagePath(filename: string): string | null {
  const base = path.basename(filename);
  if (!SAFE_FILENAME_RE.test(base)) {
    return null;
  }
  return path.join(UPLOADS_DIR, base);
}

export function getMimeFromFilename(filename: string): string {
  const ext = path.extname(filename).replace(".", "").toLowerCase();
  return EXT_TO_MIME[ext] ?? "application/octet-stream";
}

export async function readImageAsBase64(
  imagePath: string | null
): Promise<{ data: string; mimeType: string } | null> {
  if (!imagePath) return null;
  const filename = imagePath.split("/").pop();
  if (!filename) return null;

  const fullPath = resolveSafeImagePath(filename);
  if (!fullPath) return null;

  try {
    const buffer = await fs.readFile(fullPath);
    return {
      data: buffer.toString("base64"),
      mimeType: getMimeFromFilename(filename),
    };
  } catch {
    return null;
  }
}
