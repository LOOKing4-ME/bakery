import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { memoryEmail } from "@/lib/email";
import { verifySecret } from "@/lib/hash";
import { resetDatabase } from "../../../test/db";
import { createEmailUser, createPhoneUser } from "../../../test/factories";
import { RESET_LIMITS, RESET_TTL_MIN, requestPasswordReset, resetPassword } from "./password-reset";
import { createSession, validateSessionToken } from "./session";

const ip = "203.0.113.9";
const t0 = new Date("2026-11-18T10:00:00Z");
const afterMin = (m: number) => new Date(t0.getTime() + m * 60_000);

function tokenFromLastEmail(): string {
  const text = memoryEmail.sent.at(-1)?.text ?? "";
  const match = text.match(/[?&]token=([A-Za-z0-9_-]+)/);
  if (!match) throw new Error(`no token in email: ${text}`);
  return match[1];
}

describe("requestPasswordReset", () => {
  beforeEach(async () => {
    await resetDatabase();
    memoryEmail.clear();
  });

  it("emails a reset link to an existing user and stores only a hash", async () => {
    await createEmailUser({ email: "saraa@example.mn" });
    expect(await requestPasswordReset({ email: "SARAA@example.mn" }, ip, t0)).toEqual({ ok: true, value: undefined });
    expect(memoryEmail.sent).toHaveLength(1);
    expect(memoryEmail.sent[0].to).toBe("saraa@example.mn");
    const token = tokenFromLastEmail();
    const row = await db.passwordResetToken.findFirstOrThrow();
    expect(row.tokenHash).not.toBe(token);
    expect(row.expiresAt).toEqual(afterMin(RESET_TTL_MIN));
  });

  it("answers the same for unknown emails and sends nothing", async () => {
    expect(await requestPasswordReset({ email: "nobody@example.mn" }, ip, t0)).toEqual({ ok: true, value: undefined });
    expect(memoryEmail.sent).toHaveLength(0);
  });

  it("sends nothing for phone-only users", async () => {
    await createPhoneUser();
    await requestPasswordReset({ email: "x@example.mn" }, ip, t0);
    expect(memoryEmail.sent).toHaveLength(0);
  });

  it("replaces earlier unused tokens", async () => {
    await createEmailUser({ email: "saraa@example.mn" });
    await requestPasswordReset({ email: "saraa@example.mn" }, ip, t0);
    const first = tokenFromLastEmail();
    await requestPasswordReset({ email: "saraa@example.mn" }, ip, afterMin(1));
    expect(await db.passwordResetToken.count()).toBe(1);
    expect(await resetPassword({ token: first, password: "new-password-1" }, afterMin(2))).toEqual({
      ok: false,
      error: "INVALID_TOKEN",
    });
  });

  it("limits requests per email", async () => {
    await createEmailUser({ email: "saraa@example.mn" });
    for (let i = 0; i < RESET_LIMITS.perEmail.max; i++) {
      await requestPasswordReset({ email: "saraa@example.mn" }, `10.0.0.${i}`, t0);
    }
    expect(await requestPasswordReset({ email: "saraa@example.mn" }, "10.0.1.1", t0)).toEqual({
      ok: false,
      error: "RATE_LIMITED",
    });
    expect(memoryEmail.sent).toHaveLength(RESET_LIMITS.perEmail.max);
  });

  it("rejects malformed emails", async () => {
    expect(await requestPasswordReset({ email: "nope" }, ip, t0)).toEqual({ ok: false, error: "INVALID_INPUT" });
  });
});

describe("resetPassword", () => {
  beforeEach(async () => {
    await resetDatabase();
    memoryEmail.clear();
  });

  async function issueToken() {
    const { user } = await createEmailUser({ email: "saraa@example.mn" });
    await requestPasswordReset({ email: "saraa@example.mn" }, ip, t0);
    return { user, token: tokenFromLastEmail() };
  }

  it("sets the new password and ends every session", async () => {
    const { user, token } = await issueToken();
    const session = await createSession(user.id, t0);
    const r = await resetPassword({ token, password: "new-password-1" }, afterMin(5));
    expect(r).toEqual({ ok: true, value: { userId: user.id } });
    const updated = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(await verifySecret(updated.passwordHash!, "new-password-1")).toBe(true);
    expect(await validateSessionToken(session.token, afterMin(5))).toBeNull();
  });

  it("is single-use", async () => {
    const { token } = await issueToken();
    await resetPassword({ token, password: "new-password-1" }, afterMin(5));
    expect(await resetPassword({ token, password: "new-password-2" }, afterMin(6))).toEqual({
      ok: false,
      error: "INVALID_TOKEN",
    });
  });

  it("only one of two concurrent uses succeeds", async () => {
    const { token } = await issueToken();
    const results = await Promise.all([
      resetPassword({ token, password: "new-password-1" }, afterMin(5)),
      resetPassword({ token, password: "new-password-2" }, afterMin(5)),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });

  it("expires after the TTL", async () => {
    const { token } = await issueToken();
    expect(await resetPassword({ token, password: "new-password-1" }, afterMin(RESET_TTL_MIN + 1))).toEqual({
      ok: false,
      error: "INVALID_TOKEN",
    });
  });

  it("rejects unknown tokens and weak passwords", async () => {
    const { token } = await issueToken();
    expect(await resetPassword({ token: "unknown", password: "new-password-1" }, t0)).toEqual({
      ok: false,
      error: "INVALID_TOKEN",
    });
    expect(await resetPassword({ token, password: "short" }, t0)).toEqual({ ok: false, error: "INVALID_INPUT" });
  });
});
