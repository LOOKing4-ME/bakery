import { z } from "zod";
import { db } from "@/lib/db";
import { hashSecret } from "@/lib/hash";
import { type Result, err, ok } from "@/lib/result";
import { consumeOtp, gateOtp, sendOtp } from "./otp";
import { passwordSchema, phoneSchema } from "./schemas";

/**
 * Texts a reset code if the number has an account. Limits apply either way and the answer is the
 * same, so the response never reveals whether the number is registered.
 */
export async function requestPasswordReset(
  input: { phone?: unknown },
  ip: string,
  now = new Date(),
): Promise<Result<{ phone: string }, "INVALID_PHONE" | "TOO_SOON" | "RATE_LIMITED">> {
  const parsed = phoneSchema.safeParse(input.phone);
  if (!parsed.success) return err("INVALID_PHONE");
  const phone = parsed.data;

  const gate = await gateOtp(phone, ip, now);
  if (!gate.ok) return gate;

  const user = await db.user.findUnique({ where: { phone }, select: { id: true } });
  if (user) await sendOtp(phone, "reset", undefined, now);
  return ok({ phone });
}

const resetInput = z.object({ phone: phoneSchema, code: z.string().trim(), password: passwordSchema });

/** A correct code sets the new password and ends every session of the account. */
export async function resetPassword(
  input: unknown,
  ip: string,
  now = new Date(),
): Promise<Result<{ userId: string }, "INVALID_INPUT" | "INVALID_CODE" | "RATE_LIMITED">> {
  // Validate the new password before touching the code, so a typo does not burn an attempt.
  const parsed = resetInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  const { phone, code, password } = parsed.data;

  const used = await consumeOtp(phone, "reset", code, ip, now);
  if (!used.ok) return used;

  const user = await db.user.findUnique({ where: { phone }, select: { id: true } });
  if (!user) return err("INVALID_CODE");

  const passwordHash = await hashSecret(password);
  await db.$transaction([
    db.user.update({ where: { id: user.id }, data: { passwordHash } }),
    db.session.deleteMany({ where: { userId: user.id } }),
  ]);
  return ok({ userId: user.id });
}
