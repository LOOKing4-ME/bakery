import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomToken } from "@/lib/crypto";
import { env } from "@/lib/env";

/** Where processed images live. Keys are random and never derived from user input. */
export interface ImageStore {
  put(bytes: Buffer): Promise<string>;
  read(key: string): Promise<Buffer | null>;
  delete(key: string): Promise<void>;
}

// 16 random bytes in base64url + extension. Anything else is refused before touching the disk.
const KEY_RE = /^[A-Za-z0-9_-]{22}\.webp$/;
export const isImageKey = (key: string) => KEY_RE.test(key);

/** Public URL of a stored image (served by src/app/media/[...key]/route.ts). */
export const imageUrl = (key: string) => `/media/${key}`;

export class LocalDiskImageStore implements ImageStore {
  constructor(private readonly dir: string) {}

  private file(key: string) {
    if (!isImageKey(key)) throw new Error("invalid image key");
    return path.join(this.dir, key);
  }

  async put(bytes: Buffer): Promise<string> {
    const key = `${randomToken(16)}.webp`;
    await mkdir(this.dir, { recursive: true });
    await writeFile(this.file(key), bytes, { flag: "wx" });
    return key;
  }

  async read(key: string): Promise<Buffer | null> {
    if (!isImageKey(key)) return null;
    try {
      return await readFile(this.file(key));
    } catch {
      return null;
    }
  }

  async delete(key: string): Promise<void> {
    if (!isImageKey(key)) return;
    await rm(this.file(key), { force: true });
  }
}

const stores: Partial<Record<"public" | "private", ImageStore>> = {};

/**
 * "public": storefront images, served by /media. "private": order photos, served only by /orders/media
 * after an access check. They live in different folders, so a private key never resolves on /media.
 */
export function imageStore(bucket: "public" | "private" = "public"): ImageStore {
  stores[bucket] ??= new LocalDiskImageStore(path.resolve(bucket === "public" ? env().UPLOAD_DIR : env().PRIVATE_UPLOAD_DIR));
  return stores[bucket];
}
