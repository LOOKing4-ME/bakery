import { z } from "zod";
import { db } from "@/lib/db";
import { hashSecret, verifySecret } from "@/lib/hash";
import { consumeRateLimit } from "@/lib/rate-limit";
import { type Result, err, ok } from "@/lib/result";
import { normalizePhone } from "./phone";

/** Spec: more than 10 attempts from one IP within 15 minutes is blocked. */
export const LOGIN_LIMIT = { max: 10, windowSec: 15 * 60 } as const;

export type LoginError = "INVALID_INPUT" | "INVALID_CREDENTIALS" | "RATE_LIMITED";

const loginInput = z.object({ identifier: z.string().trim().min(1).max(254), password: z.string().min(1).max(128) });

/** An identifier with "@" is an email; anything else must be a phone number. */
function lookupKey(identifier: string): { email: string } | { phone: string } | null {
  if (identifier.includes("@")) return { email: identifier.toLowerCase() };
  const phone = normalizePhone(identifier);
  return phone ? { phone } : null;
}

// Verified against when no account matches, so both paths take the same time.
let dummyHash: Promise<string> | undefined;

export async function loginWithPassword(
  input: unknown,
  ip: string,
): Promise<Result<{ userId: string; isAdmin: boolean }, LoginError>> {
  const parsed = loginInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");

  const limit = await consumeRateLimit(`login:ip:${ip}`, LOGIN_LIMIT.max, LOGIN_LIMIT.windowSec);
  if (!limit.allowed) return err("RATE_LIMITED");

  const { identifier, password } = parsed.data;
  const key = lookupKey(identifier);
  const user = key ? await db.user.findUnique({ where: key, select: { id: true, passwordHash: true, isAdmin: true } }) : null;

  if (!user?.passwordHash) {
    await verifySecret(await (dummyHash ??= hashSecret("timing-equalizer")), password);
    return err("INVALID_CREDENTIALS");
  }
  if (!(await verifySecret(user.passwordHash, password))) return err("INVALID_CREDENTIALS");
  return ok({ userId: user.id, isAdmin: user.isAdmin });
}
