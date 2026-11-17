import sharp from "sharp";
import { type Result, err, ok } from "@/lib/result";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_EDGE_PX = 1600;

export type ImageKind = "jpeg" | "png" | "webp";

/** Identifies an image by its first bytes, never by file name or declared type. */
export function detectImageType(bytes: Uint8Array): ImageKind | null {
  const b = bytes;
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (
    b.length >= 8 &&
    b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 &&
    b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a
  ) {
    return "png";
  }
  if (
    b.length >= 12 &&
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && // RIFF
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50 // WEBP
  ) {
    return "webp";
  }
  return null;
}

export type ProcessedImage = { bytes: Buffer; width: number; height: number };
export type UploadError = "EMPTY" | "TOO_LARGE" | "NOT_AN_IMAGE" | "UNREADABLE";

/**
 * Turns an untrusted upload into a safe WebP: checks size and real type, applies the EXIF
 * orientation, shrinks to MAX_EDGE_PX and re-encodes. sharp writes no metadata unless asked,
 * so EXIF (including GPS location) and other embedded data are dropped.
 */
export async function processUpload(input: Uint8Array): Promise<Result<ProcessedImage, UploadError>> {
  if (input.length === 0) return err("EMPTY");
  if (input.length > MAX_UPLOAD_BYTES) return err("TOO_LARGE");
  if (!detectImageType(input)) return err("NOT_AN_IMAGE");

  try {
    const { data, info } = await sharp(input, { failOn: "error", limitInputPixels: 40_000_000 })
      .rotate()
      .resize({ width: MAX_EDGE_PX, height: MAX_EDGE_PX, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    return ok({ bytes: data, width: info.width, height: info.height });
  } catch {
    return err("UNREADABLE");
  }
}
