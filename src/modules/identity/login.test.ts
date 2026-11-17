import { beforeEach, describe, expect, it } from "vitest";
import { resetDatabase } from "../../../test/db";
import { createEmailUser, createPhoneUser } from "../../../test/factories";
import { LOGIN_LIMIT, loginWithEmail } from "./login";

const ip = "203.0.113.7";

describe("loginWithEmail", () => {
  beforeEach(resetDatabase);

  it("returns the user for correct credentials, case-insensitive email", async () => {
    const { user, password } = await createEmailUser({ email: "saraa@example.mn" });
    const r = await loginWithEmail({ email: "SARAA@example.mn", password }, ip);
    expect(r).toEqual({ ok: true, value: { userId: user.id } });
  });

  it("gives the same error for a wrong password and an unknown email", async () => {
    await createEmailUser({ email: "saraa@example.mn" });
    const wrong = await loginWithEmail({ email: "saraa@example.mn", password: "wrongpass1" }, ip);
    const unknown = await loginWithEmail({ email: "nobody@example.mn", password: "wrongpass1" }, ip);
    expect(wrong).toEqual({ ok: false, error: "INVALID_CREDENTIALS" });
    expect(unknown).toEqual(wrong);
  });

  it("rejects users without a password (phone-only)", async () => {
    await createPhoneUser();
    const r = await loginWithEmail({ email: "x@example.mn", password: "whatever1" }, ip);
    expect(r).toEqual({ ok: false, error: "INVALID_CREDENTIALS" });
  });

  it("rejects malformed input", async () => {
    expect(await loginWithEmail({ email: "nope" }, ip)).toEqual({ ok: false, error: "INVALID_INPUT" });
  });

  it("blocks an IP after the attempt limit, even with the right password", async () => {
    const { password } = await createEmailUser({ email: "saraa@example.mn" });
    for (let i = 0; i < LOGIN_LIMIT.max; i++) {
      await loginWithEmail({ email: "saraa@example.mn", password: "wrongpass1" }, ip);
    }
    const blocked = await loginWithEmail({ email: "saraa@example.mn", password }, ip);
    expect(blocked).toEqual({ ok: false, error: "RATE_LIMITED" });
    const otherIp = await loginWithEmail({ email: "saraa@example.mn", password }, "198.51.100.1");
    expect(otherIp.ok).toBe(true);
  });
});
