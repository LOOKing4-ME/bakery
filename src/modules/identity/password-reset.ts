import { z } from "zod";
import { db } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/crypto";
import { emailSender } from "@/lib/email";
import { env } from "@/lib/env";
import { hashSecret } from "@/lib/hash";
import { consumeRateLimit } from "@/lib/rate-limit";
import { type Result, err, ok } from "@/lib/result";
import { emailSchema, passwordSchema } from "./schemas";

export const RESET_TTL_MIN = 30;
export const RESET_LIMITS = {
  perIp: { max: 10, windowSec: 15 * 60 },
  perEmail: { max: 3, windowSec: 60 * 60 },
} as const;

const requestInput = z.object({ email: emailSchema });
const resetInput = z.object({ token: z.string().min(1).max(200), password: passwordSchema });

/**
 * Emails a reset link if the address belongs to a password user.
 * The answer never reveals whether the address is registered.
 */
export async function requestPasswordReset(
  input: unknown,
  ip: string,
  now = new Date(),
): Promise<Result<void, "INVALID_INPUT" | "RATE_LIMITED">> {
  const parsed = requestInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  const { email } = parsed.data;

  const byIp = await consumeRateLimit(`reset:ip:${ip}`, RESET_LIMITS.perIp.max, RESET_LIMITS.perIp.windowSec, now);
  const byEmail = await consumeRateLimit(
    `reset:email:${email}`,
    RESET_LIMITS.perEmail.max,
    RESET_LIMITS.perEmail.windowSec,
    now,
  );
  if (!byIp.allowed || !byEmail.allowed) return err("RATE_LIMITED");

  const user = await db.user.findUnique({ where: { email }, select: { id: true, passwordHash: true } });
  if (!user?.passwordHash) return ok(undefined);

  const token = randomToken();
  await db.$transaction([
    db.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
    db.passwordResetToken.create({
      data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(now.getTime() + RESET_TTL_MIN * 60_000) },
    }),
  ]);

  const link = `${env().APP_URL}/reset?token=${token}`;
  await emailSender().send({
    to: email,
    subject: "Нууц үг сэргээх",
    text: [
      "Сайн байна уу,",
      "",
      `Нууц үгээ шинэчлэхийн тулд ${RESET_TTL_MIN} минутын дотор доорх холбоосоор орно уу:`,
      link,
      "",
      "Хэрэв та хүсэлт гаргаагүй бол энэ имэйлийг үл тоомсорлоно уу.",
    ].join("\n"),
  });
  return ok(undefined);
}

/** Sets a new password from a valid reset token, then ends every session of that user. */
export async function resetPassword(
  input: unknown,
  now = new Date(),
): Promise<Result<{ userId: string }, "INVALID_INPUT" | "INVALID_TOKEN">> {
  const parsed = resetInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  const { token, password } = parsed.data;

  const row = await db.passwordResetToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!row || row.usedAt || row.expiresAt.getTime() <= now.getTime()) return err("INVALID_TOKEN");

  const passwordHash = await hashSecret(password);
  const applied = await db.$transaction(async (tx) => {
    // Claim the token atomically so two concurrent submissions cannot both succeed.
    const claimed = await tx.passwordResetToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: now } });
    if (claimed.count !== 1) return false;
    await tx.user.update({ where: { id: row.userId }, data: { passwordHash } });
    await tx.session.deleteMany({ where: { userId: row.userId } });
    await tx.passwordResetToken.deleteMany({ where: { userId: row.userId, id: { not: row.id } } });
    return true;
  });

  return applied ? ok({ userId: row.userId }) : err("INVALID_TOKEN");
}
