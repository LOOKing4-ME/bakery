import "server-only";
import { headers } from "next/headers";

/**
 * Best-effort client IP for rate limiting. Takes the first X-Forwarded-For entry, which is only
 * trustworthy behind a proxy that overwrites the header (the deployment must guarantee this).
 */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

/** Only same-site relative paths are allowed as post-login destinations (no open redirects). */
export function safeNextPath(value: unknown, fallback = "/"): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return fallback;
  }
  return value;
}
