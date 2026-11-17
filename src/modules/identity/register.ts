import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { hashSecret } from "@/lib/hash";
import { type Result, err, ok } from "@/lib/result";
import { consumeOtp, gateOtp, sendOtp } from "./otp";
import { normalizePhone } from "./phone";
import { pendingRegistration, registerInput } from "./schemas";

export type StartRegistrationError =
  | "INVALID_INPUT"
  | "INVALID_PHONE"
  | "PHONE_TAKEN"
  | "EMAIL_TAKEN"
  | "TOO_SOON"
  | "RATE_LIMITED";

export type CompleteRegistrationError = "INVALID_PHONE" | "INVALID_CODE" | "PHONE_TAKEN" | "EMAIL_TAKEN" | "RATE_LIMITED";

/**
 * Step 1: checks the details and texts a code to the phone. Nothing is created yet; the details
 * (with the password already hashed) wait next to the code.
 */
export async function startRegistration(
  input: unknown,
  ip: string,
  now = new Date(),
): Promise<Result<{ phone: string }, StartRegistrationError>> {
  const parsed = registerInput.safeParse(input);
  if (!parsed.success) {
    // A typed-but-wrong number gets its own message; a missing field is just invalid input.
    const phoneIssue = parsed.error.issues.some((i) => i.message === "INVALID_PHONE");
    return err(phoneIssue ? "INVALID_PHONE" : "INVALID_INPUT");
  }
  const { name, phone, password, email } = parsed.data;

  if (await db.user.findUnique({ where: { phone }, select: { id: true } })) return err("PHONE_TAKEN");
  if (email && (await db.user.findUnique({ where: { email }, select: { id: true } }))) return err("EMAIL_TAKEN");

  const gate = await gateOtp(phone, ip, now);
  if (!gate.ok) return gate;

  await sendOtp(phone, "register", { name, email: email ?? null, passwordHash: await hashSecret(password) }, now);
  return ok({ phone });
}

/** Sends a fresh code for a registration started within the last hour, reusing its pending details. */
export async function resendRegistrationCode(
  input: { phone?: unknown },
  ip: string,
  now = new Date(),
): Promise<Result<{ phone: string }, "INVALID_PHONE" | "NOT_PENDING" | "TOO_SOON" | "RATE_LIMITED">> {
  const phone = normalizePhone(typeof input.phone === "string" ? input.phone : "");
  if (!phone) return err("INVALID_PHONE");

  const latest = await db.otpChallenge.findFirst({
    where: { phone, purpose: "register", usedAt: null, createdAt: { gt: new Date(now.getTime() - 3600_000) } },
    orderBy: { createdAt: "desc" },
  });
  const pending = pendingRegistration.safeParse(latest?.payload);
  if (!pending.success) return err("NOT_PENDING");

  const gate = await gateOtp(phone, ip, now);
  if (!gate.ok) return gate;
  await sendOtp(phone, "register", pending.data, now);
  return ok({ phone });
}

/** Step 2: a correct code creates the account from the pending details. */
export async function completeRegistration(
  input: { phone?: unknown; code?: unknown },
  ip: string,
  now = new Date(),
): Promise<Result<{ userId: string }, CompleteRegistrationError>> {
  const phone = normalizePhone(typeof input.phone === "string" ? input.phone : "");
  if (!phone) return err("INVALID_PHONE");
  const code = typeof input.code === "string" ? input.code.trim() : "";

  const used = await consumeOtp(phone, "register", code, ip, now);
  if (!used.ok) return used;
  const pending = pendingRegistration.parse(used.value.payload);

  try {
    const user = await db.user.create({
      data: { phone, name: pending.name, email: pending.email, passwordHash: pending.passwordHash },
    });
    return ok({ userId: user.id });
  } catch (e) {
    // Someone completed a registration with the same phone or email in the meantime.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const target = String(e.meta?.target ?? "");
      return err(target.includes("email") ? "EMAIL_TAKEN" : "PHONE_TAKEN");
    }
    throw e;
  }
}
