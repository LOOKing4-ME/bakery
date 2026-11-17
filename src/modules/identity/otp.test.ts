import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { memorySms } from "@/lib/sms";
import { resetDatabase } from "../../../test/db";
import { lastSmsCode, wrongCode } from "../../../test/otp";
import { OTP, consumeOtp, gateOtp, sendOtp } from "./otp";

const ip = "203.0.113.20";
const phone = "+97688112233";
const t0 = new Date("2026-11-18T10:00:00Z");
const afterSec = (s: number) => new Date(t0.getTime() + s * 1000);

describe("gateOtp", () => {
  beforeEach(resetDatabase);

  it(`allows one code per ${OTP.resendSec} seconds per number`, async () => {
    expect((await gateOtp(phone, ip, t0)).ok).toBe(true);
    expect(await gateOtp(phone, ip, afterSec(OTP.resendSec - 1))).toEqual({ ok: false, error: "TOO_SOON" });
    expect((await gateOtp(phone, ip, afterSec(OTP.resendSec))).ok).toBe(true);
  });

  it(`allows at most ${OTP.perPhonePerHour} codes per number per hour`, async () => {
    for (let i = 0; i < OTP.perPhonePerHour; i++) {
      expect((await gateOtp(phone, `10.0.0.${i}`, afterSec(i * OTP.resendSec))).ok).toBe(true);
    }
    expect(await gateOtp(phone, "10.0.1.1", afterSec(OTP.perPhonePerHour * OTP.resendSec))).toEqual({
      ok: false,
      error: "RATE_LIMITED",
    });
  });

  it(`allows at most ${OTP.perIpPerHour} codes per IP per hour`, async () => {
    for (let i = 0; i < OTP.perIpPerHour; i++) {
      expect((await gateOtp(`+9769${String(i).padStart(7, "0")}`, ip, t0)).ok).toBe(true);
    }
    expect(await gateOtp("+97699999999", ip, t0)).toEqual({ ok: false, error: "RATE_LIMITED" });
  });
});

describe("sendOtp / consumeOtp", () => {
  beforeEach(async () => {
    await resetDatabase();
    memorySms.clear();
  });

  it("texts a 6-digit code, stores only its hash, and returns the payload once", async () => {
    await sendOtp(phone, "register", { name: "Бат" }, t0);
    expect(memorySms.sent[0].to).toBe(phone);
    const code = lastSmsCode();
    const row = await db.otpChallenge.findFirstOrThrow();
    expect(row.codeHash).not.toContain(code);
    expect(row.expiresAt).toEqual(afterSec(OTP.ttlSec));

    expect(await consumeOtp(phone, "register", code, ip, afterSec(10))).toEqual({
      ok: true,
      value: { payload: { name: "Бат" } },
    });
    expect(await consumeOtp(phone, "register", code, ip, afterSec(11))).toEqual({ ok: false, error: "INVALID_CODE" });
  });

  it("keeps purposes apart", async () => {
    await sendOtp(phone, "reset", undefined, t0);
    expect(await consumeOtp(phone, "register", lastSmsCode(), ip, afterSec(5))).toEqual({
      ok: false,
      error: "INVALID_CODE",
    });
  });

  it("a new code replaces the previous one", async () => {
    await sendOtp(phone, "reset", undefined, t0);
    const first = lastSmsCode();
    await sendOtp(phone, "reset", undefined, afterSec(60));
    expect((await consumeOtp(phone, "reset", first, ip, afterSec(61))).ok).toBe(false);
    expect((await consumeOtp(phone, "reset", lastSmsCode(), ip, afterSec(62))).ok).toBe(true);
  });

  it(`expires after ${OTP.ttlSec} seconds`, async () => {
    await sendOtp(phone, "reset", undefined, t0);
    expect((await consumeOtp(phone, "reset", lastSmsCode(), ip, afterSec(OTP.ttlSec + 1))).ok).toBe(false);
  });

  it(`dies after ${OTP.maxAttempts} wrong attempts, even if the right code follows`, async () => {
    await sendOtp(phone, "reset", undefined, t0);
    const code = lastSmsCode();
    for (let i = 0; i < OTP.maxAttempts; i++) {
      expect((await consumeOtp(phone, "reset", wrongCode(code), ip, afterSec(10 + i))).ok).toBe(false);
    }
    expect((await consumeOtp(phone, "reset", code, ip, afterSec(30))).ok).toBe(false);
  });

  it("does not let concurrent guesses exceed the attempt limit", async () => {
    await sendOtp(phone, "reset", undefined, t0);
    const code = lastSmsCode();
    await Promise.all(Array.from({ length: 20 }, () => consumeOtp(phone, "reset", wrongCode(code), ip, afterSec(10))));
    expect((await db.otpChallenge.findFirstOrThrow()).attempts).toBe(OTP.maxAttempts);
  });

  it("rejects non-numeric codes without counting an attempt", async () => {
    await sendOtp(phone, "reset", undefined, t0);
    expect(await consumeOtp(phone, "reset", "12ab56", ip, afterSec(5))).toEqual({ ok: false, error: "INVALID_CODE" });
    expect((await db.otpChallenge.findFirstOrThrow()).attempts).toBe(0);
  });
});
