import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { env } from "./env";

const VERSION = "v1";
const ALGO = "aes-256-gcm";

function loadKey(keyBase64?: string): Buffer {
  const key = Buffer.from(keyBase64 ?? env().DATA_ENCRYPTION_KEY, "base64");
  if (key.length !== 32) throw new Error("Encryption key must be 32 bytes");
  return key;
}

/** Encrypts with AES-256-GCM. Output: `v1:<iv>:<tag>:<ciphertext>` (base64url parts). */
export function encrypt(plaintext: string, keyBase64?: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGO, loadKey(keyBase64), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv, tag, ciphertext].map((p) => (typeof p === "string" ? p : p.toString("base64url"))).join(":");
}

/** Decrypts a value produced by `encrypt`. Throws on wrong key, tampering, or unknown format. */
export function decrypt(payload: string, keyBase64?: string): string {
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== VERSION) throw new Error("Unsupported ciphertext format");
  const [, iv, tag, ciphertext] = parts.map((p) => Buffer.from(p, "base64url"));
  const decipher = createDecipheriv(ALGO, loadKey(keyBase64), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

/** Random URL-safe token (default 32 bytes) for sessions and reset links. */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** SHA-256 of a high-entropy token, for lookup by hash. Not for passwords. */
export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}
