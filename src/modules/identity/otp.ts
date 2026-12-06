import { randomInt } from "node:crypto";
import type { OtpPurpose, Prisma } from "@prisma/client";
import { claimCooldown } from "@/lib/cooldown";
import { db } from "@/lib/db";
import { hashSecret, verifySecret } from "@/lib/hash";
import { consumeRateLimit } from "@/lib/rate-limit";
import { type Result, err, ok } from "@/lib/result";
import { smsSender } from "@/lib/sms";

export const OTP = {
  ttlSec: 5 * 60,
  maxAttempts: 5,
  resendSec: 60,
  perPhonePerHour: 5,
  perIpPerHour: 20,
  verifyPerIp: { max: 30, windowSec: 15 * 60 },
} as const;

const SMS_TEXT: Record<OtpPurpose, (code: string) => string> = {
  register: (code) => `Бүртгэл баталгаажуулах код: ${code}. ${OTP.ttlSec / 60} минут хүчинтэй. Хэнд ч бүү хэл.`,
  reset: (code) => `Нууц үг сэргээх код: ${code}. ${OTP.ttlSec / 60} минут хүчинтэй. Хэнд ч бүү хэл.`,
};

/**
 * Applies the sending limits for a number: one code per `resendSec`, `perPhonePerHour` per number and
 * `perIpPerHour` per IP. Callers run this even when they will not send (unknown number on reset),
 * so the answer never depends on whether the number has an account.
 */
export async function gateOtp(phone: string, ip: string, now = new Date()): Promise<Result<void, "TOO_SOON" | "RATE_LIMITED">> {
  if (!(await claimCooldown(`otp:phone:${phone}`, OTP.resendSec, now))) return err("TOO_SOON");
  const byPhone = await consumeRateLimit(`otp:phone:${phone}`, OTP.perPhonePerHour, 3600, now);
  const byIp = await consumeRateLimit(`otp:ip:${ip}`, OTP.perIpPerHour, 3600, now);
  if (!byPhone.allowed || !byIp.allowed) return err("RATE_LIMITED");
  return ok(undefined);
}

/** Creates a code for `purpose` (replacing earlier unused ones) and texts it. Call after gateOtp. */
export async function sendOtp(
  phone: string,
  purpose: OtpPurpose,
  payload: Prisma.InputJsonValue | undefined,
  now = new Date(),
): Promise<void> {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.$transaction([
    db.otpChallenge.deleteMany({ where: { phone, purpose, usedAt: null } }),
    db.otpChallenge.create({
      data: {
        phone,
        purpose,
        payload,
        codeHash: await hashSecret(code),
        createdAt: now,
        expiresAt: new Date(now.getTime() + OTP.ttlSec * 1000),
      },
    }),
  ]);
  await smsSender().send(phone, SMS_TEXT[purpose](code));
}

/**
 * Checks and uses up a code. Each check counts as an attempt (atomically, so parallel guesses cannot
 * exceed the limit); after `maxAttempts` the code is dead. Returns the payload stored with the code.
 */
export async function consumeOtp(
  phone: string,
  purpose: OtpPurpose,
  code: string,
  ip: string,
  now = new Date(),
): Promise<Result<{ payload: Prisma.JsonValue }, "INVALID_CODE" | "RATE_LIMITED">> {
  if (!/^\d{6}$/.test(code)) return err("INVALID_CODE");

  const limit = await consumeRateLimit(`otp:verify:ip:${ip}`, OTP.verifyPerIp.max, OTP.verifyPerIp.windowSec, now);
  if (!limit.allowed) return err("RATE_LIMITED");

  const challenge = await db.otpChallenge.findFirst({
    where: { phone, purpose, usedAt: null, expiresAt: { gt: now } },
    orderBy: { createdAt: "desc" },
  });
  if (!challenge) return err("INVALID_CODE");

  const counted = await db.otpChallenge.updateMany({
    where: { id: challenge.id, usedAt: null, attempts: { lt: OTP.maxAttempts } },
    data: { attempts: { increment: 1 } },
  });
  if (counted.count !== 1) return err("INVALID_CODE");
  if (!(await verifySecret(challenge.codeHash, code))) return err("INVALID_CODE");

  const claimed = await db.otpChallenge.updateMany({
    where: { id: challenge.id, usedAt: null },
    data: { usedAt: now },
  });
  if (claimed.count !== 1) return err("INVALID_CODE");
  return ok({ payload: challenge.payload });
}
