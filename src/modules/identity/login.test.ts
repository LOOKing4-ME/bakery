import { beforeEach, describe, expect, it } from "vitest";
import { resetDatabase } from "../../../test/db";
import { createPasswordlessUser, createUser } from "../../../test/factories";
import { LOGIN_LIMIT, loginWithPassword } from "./login";

const ip = "203.0.113.7";

describe("loginWithPassword", () => {
  beforeEach(resetDatabase);

  it.each(["88112233", "8811 2233", "+97688112233", "SARAA@example.mn"])("accepts identifier %s", async (identifier) => {
    const { user, password } = await createUser({ phone: "+97688112233", email: "saraa@example.mn" });
    expect(await loginWithPassword({ identifier, password }, ip)).toEqual({ ok: true, value: { userId: user.id, isAdmin: false } });
  });

  it("gives the same error for a wrong password, an unknown account and a junk identifier", async () => {
    await createUser({ phone: "+97688112233" });
    const wrong = await loginWithPassword({ identifier: "88112233", password: "wrongpass1" }, ip);
    expect(wrong).toEqual({ ok: false, error: "INVALID_CREDENTIALS" });
    expect(await loginWithPassword({ identifier: "99887766", password: "wrongpass1" }, ip)).toEqual(wrong);
    expect(await loginWithPassword({ identifier: "nobody@example.mn", password: "wrongpass1" }, ip)).toEqual(wrong);
    expect(await loginWithPassword({ identifier: "hello", password: "wrongpass1" }, ip)).toEqual(wrong);
  });

  it("rejects accounts without a password", async () => {
    await createPasswordlessUser("+97688112233");
    expect(await loginWithPassword({ identifier: "88112233", password: "anything1" }, ip)).toEqual({
      ok: false,
      error: "INVALID_CREDENTIALS",
    });
  });

  it("rejects empty input", async () => {
    expect(await loginWithPassword({ identifier: "", password: "" }, ip)).toEqual({ ok: false, error: "INVALID_INPUT" });
  });

  it("blocks an IP after the attempt limit, even with the right password", async () => {
    const { password } = await createUser({ phone: "+97688112233" });
    for (let i = 0; i < LOGIN_LIMIT.max; i++) {
      await loginWithPassword({ identifier: "88112233", password: "wrongpass1" }, ip);
    }
    expect(await loginWithPassword({ identifier: "88112233", password }, ip)).toEqual({
      ok: false,
      error: "RATE_LIMITED",
    });
    expect((await loginWithPassword({ identifier: "88112233", password }, "198.51.100.1")).ok).toBe(true);
  });
});
