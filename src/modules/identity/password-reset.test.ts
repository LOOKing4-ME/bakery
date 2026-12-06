import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { verifySecret } from "@/lib/hash";
import { memorySms } from "@/lib/sms";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { lastSmsCode, wrongCode } from "../../../test/otp";
import { requestPasswordReset, resetPassword } from "./password-reset";
import { createSession, validateSessionToken } from "./session";

const ip = "203.0.113.9";
const phone = "+97688112233";
const t0 = new Date("2026-11-18T10:00:00Z");
const afterSec = (s: number) => new Date(t0.getTime() + s * 1000);

describe("password reset by SMS code", () => {
  beforeEach(async () => {
    await resetDatabase();
    memorySms.clear();
  });

  it("texts a code to a registered number", async () => {
    await createUser({ phone });
    expect(await requestPasswordReset({ phone: "8811 2233" }, ip, t0)).toEqual({ ok: true, value: { phone } });
    expect(memorySms.sent).toHaveLength(1);
    expect(memorySms.sent[0].to).toBe(phone);
  });

  it("answers the same for an unknown number, sends nothing, and still applies the resend gate", async () => {
    expect(await requestPasswordReset({ phone }, ip, t0)).toEqual({ ok: true, value: { phone } });
    expect(memorySms.sent).toHaveLength(0);
    expect(await requestPasswordReset({ phone }, ip, afterSec(5))).toEqual({ ok: false, error: "TOO_SOON" });
  });

  it("sets the new password and ends every session", async () => {
    const { user } = await createUser({ phone, password: "old-password-1" });
    const session = await createSession(user.id, t0);
    await requestPasswordReset({ phone }, ip, t0);
    const r = await resetPassword({ phone, code: lastSmsCode(), password: "new-password-1" }, ip, afterSec(30));
    expect(r).toEqual({ ok: true, value: { userId: user.id } });
    const updated = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(await verifySecret(updated.passwordHash!, "new-password-1")).toBe(true);
    expect(await validateSessionToken(session.token, afterSec(30))).toBeNull();
  });

  it("a code works once", async () => {
    await createUser({ phone });
    await requestPasswordReset({ phone }, ip, t0);
    const code = lastSmsCode();
    expect((await resetPassword({ phone, code, password: "new-password-1" }, ip, afterSec(5))).ok).toBe(true);
    expect(await resetPassword({ phone, code, password: "new-password-2" }, ip, afterSec(6))).toEqual({
      ok: false,
      error: "INVALID_CODE",
    });
  });

  it("a wrong code changes nothing", async () => {
    await createUser({ phone, password: "old-password-1" });
    await requestPasswordReset({ phone }, ip, t0);
    const r = await resetPassword({ phone, code: wrongCode(lastSmsCode()), password: "new-password-1" }, ip, afterSec(5));
    expect(r).toEqual({ ok: false, error: "INVALID_CODE" });
    const user = await db.user.findUniqueOrThrow({ where: { phone } });
    expect(await verifySecret(user.passwordHash!, "old-password-1")).toBe(true);
  });

  it("a weak new password does not use up the code", async () => {
    await createUser({ phone });
    await requestPasswordReset({ phone }, ip, t0);
    const code = lastSmsCode();
    expect(await resetPassword({ phone, code, password: "short" }, ip, afterSec(5))).toEqual({
      ok: false,
      error: "INVALID_INPUT",
    });
    expect((await resetPassword({ phone, code, password: "long-enough-1" }, ip, afterSec(6))).ok).toBe(true);
  });

  it("a registration code cannot reset a password", async () => {
    await createUser({ phone });
    const { sendOtp } = await import("./otp");
    await sendOtp(phone, "register", { name: "x", email: null, passwordHash: "h" }, t0);
    expect(await resetPassword({ phone, code: lastSmsCode(), password: "new-password-1" }, ip, afterSec(5))).toEqual({
      ok: false,
      error: "INVALID_CODE",
    });
  });

  it("rejects malformed numbers", async () => {
    expect(await requestPasswordReset({ phone: "12" }, ip, t0)).toEqual({ ok: false, error: "INVALID_PHONE" });
  });
});
