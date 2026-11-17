import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { verifySecret } from "@/lib/hash";
import { memorySms } from "@/lib/sms";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { lastSmsCode, wrongCode } from "../../../test/otp";
import { completeRegistration, resendRegistrationCode, startRegistration } from "./register";

const ip = "203.0.113.30";
const t0 = new Date("2026-11-18T10:00:00Z");
const afterSec = (s: number) => new Date(t0.getTime() + s * 1000);
const valid = { name: " Болд ", phone: "8811 2233", password: "password123", email: " Bold@Example.MN " };

describe("registration with phone verification", () => {
  beforeEach(async () => {
    await resetDatabase();
    memorySms.clear();
  });

  it("creates nothing until the code is entered, then creates the verified user", async () => {
    expect(await startRegistration(valid, ip, t0)).toEqual({ ok: true, value: { phone: "+97688112233" } });
    expect(memorySms.sent[0].to).toBe("+97688112233");
    expect(await db.user.count()).toBe(0);

    const pending = await db.otpChallenge.findFirstOrThrow();
    expect(JSON.stringify(pending.payload)).not.toContain("password123");

    const r = await completeRegistration({ phone: "+97688112233", code: lastSmsCode() }, ip, afterSec(30));
    expect(r.ok).toBe(true);
    const user = await db.user.findFirstOrThrow();
    expect(user).toMatchObject({ phone: "+97688112233", email: "bold@example.mn", name: "Болд" });
    expect(await verifySecret(user.passwordHash!, "password123")).toBe(true);
  });

  it("email is optional", async () => {
    await startRegistration({ ...valid, email: "" }, ip, t0);
    await completeRegistration({ phone: valid.phone, code: lastSmsCode() }, ip, afterSec(5));
    expect((await db.user.findFirstOrThrow()).email).toBeNull();
  });

  it("a wrong code creates nothing", async () => {
    await startRegistration(valid, ip, t0);
    const r = await completeRegistration({ phone: valid.phone, code: wrongCode(lastSmsCode()) }, ip, afterSec(5));
    expect(r).toEqual({ ok: false, error: "INVALID_CODE" });
    expect(await db.user.count()).toBe(0);
  });

  it("rejects a phone or email that is already registered", async () => {
    await createUser({ phone: "+97688112233", email: "taken@example.mn" });
    expect(await startRegistration(valid, ip, t0)).toEqual({ ok: false, error: "PHONE_TAKEN" });
    expect(await startRegistration({ ...valid, phone: "99112233", email: "TAKEN@example.mn" }, ip, t0)).toEqual({
      ok: false,
      error: "EMAIL_TAKEN",
    });
    expect(memorySms.sent).toHaveLength(0);
  });

  it("reports a phone taken between the two steps", async () => {
    await startRegistration(valid, ip, t0);
    const code = lastSmsCode();
    await createUser({ phone: "+97688112233", email: null });
    expect(await completeRegistration({ phone: valid.phone, code }, ip, afterSec(5))).toEqual({
      ok: false,
      error: "PHONE_TAKEN",
    });
  });

  it("reports an email taken between the two steps", async () => {
    await startRegistration(valid, ip, t0);
    const code = lastSmsCode();
    await createUser({ phone: "+97699000000", email: "bold@example.mn" });
    expect(await completeRegistration({ phone: valid.phone, code }, ip, afterSec(5))).toEqual({
      ok: false,
      error: "EMAIL_TAKEN",
    });
  });

  it("applies the resend gate", async () => {
    await startRegistration(valid, ip, t0);
    expect(await startRegistration(valid, ip, afterSec(10))).toEqual({ ok: false, error: "TOO_SOON" });
  });

  it("resends a code that replaces the first, keeping the pending details", async () => {
    await startRegistration(valid, ip, t0);
    const first = lastSmsCode();
    expect(await resendRegistrationCode({ phone: valid.phone }, ip, afterSec(10))).toEqual({
      ok: false,
      error: "TOO_SOON",
    });
    expect((await resendRegistrationCode({ phone: valid.phone }, ip, afterSec(60))).ok).toBe(true);
    expect((await completeRegistration({ phone: valid.phone, code: first }, ip, afterSec(61))).ok).toBe(false);
    expect((await completeRegistration({ phone: valid.phone, code: lastSmsCode() }, ip, afterSec(62))).ok).toBe(true);
    expect((await db.user.findFirstOrThrow()).name).toBe("Болд");
  });

  it("will not resend without a pending registration", async () => {
    expect(await resendRegistrationCode({ phone: valid.phone }, ip, t0)).toEqual({ ok: false, error: "NOT_PENDING" });
    expect(await resendRegistrationCode({ phone: "x" }, ip, t0)).toEqual({ ok: false, error: "INVALID_PHONE" });
  });

  it.each([
    ["bad phone", { ...valid, phone: "1234" }, "INVALID_PHONE"],
    ["short password", { ...valid, password: "short" }, "INVALID_INPUT"],
    ["empty name", { ...valid, name: "  " }, "INVALID_INPUT"],
    ["bad email", { ...valid, email: "nope" }, "INVALID_INPUT"],
    ["nothing", {}, "INVALID_INPUT"],
  ])("rejects %s", async (_label, input, error) => {
    expect(await startRegistration(input, ip, t0)).toEqual({ ok: false, error });
  });

  it("rejects completion for a malformed phone", async () => {
    expect(await completeRegistration({ phone: "1", code: "123456" }, ip, t0)).toEqual({
      ok: false,
      error: "INVALID_PHONE",
    });
  });
});
