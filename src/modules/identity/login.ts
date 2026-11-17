import { db } from "@/lib/db";
import { hashSecret, verifySecret } from "@/lib/hash";
import { consumeRateLimit } from "@/lib/rate-limit";
import { type Result, err, ok } from "@/lib/result";
import { loginInput } from "./schemas";

/** Spec: more than 10 attempts from one IP within 15 minutes is blocked. */
export const LOGIN_LIMIT = { max: 10, windowSec: 15 * 60 } as const;

export type LoginError = "INVALID_INPUT" | "INVALID_CREDENTIALS" | "RATE_LIMITED";

// Verified against when the email is unknown, so both paths take the same time.
let dummyHash: Promise<string> | undefined;

export async function loginWithEmail(input: unknown, ip: string): Promise<Result<{ userId: string }, LoginError>> {
  const parsed = loginInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");

  const limit = await consumeRateLimit(`login:ip:${ip}`, LOGIN_LIMIT.max, LOGIN_LIMIT.windowSec);
  if (!limit.allowed) return err("RATE_LIMITED");

  const { email, password } = parsed.data;
  const user = await db.user.findUnique({ where: { email }, select: { id: true, passwordHash: true } });

  if (!user?.passwordHash) {
    await verifySecret(await (dummyHash ??= hashSecret("timing-equalizer")), password);
    return err("INVALID_CREDENTIALS");
  }
  if (!(await verifySecret(user.passwordHash, password))) return err("INVALID_CREDENTIALS");

  return ok({ userId: user.id });
}
