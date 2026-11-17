import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { verifySecret } from "@/lib/hash";
import { resetDatabase } from "../../../test/db";
import { registerWithEmail } from "./register";

const valid = { email: "  Bold@Example.MN ", password: "password123", name: " Болд " };

describe("registerWithEmail", () => {
  beforeEach(resetDatabase);

  it("creates a user with a normalized email and hashed password", async () => {
    const r = await registerWithEmail(valid);
    expect(r.ok).toBe(true);
    const user = await db.user.findFirstOrThrow();
    expect(user.email).toBe("bold@example.mn");
    expect(user.name).toBe("Болд");
    expect(user.passwordHash).not.toContain("password123");
    expect(await verifySecret(user.passwordHash!, "password123")).toBe(true);
  });

  it("rejects a duplicate email regardless of case", async () => {
    await registerWithEmail(valid);
    const r = await registerWithEmail({ ...valid, email: "BOLD@example.mn" });
    expect(r).toEqual({ ok: false, error: "EMAIL_TAKEN" });
    expect(await db.user.count()).toBe(1);
  });

  it("handles a concurrent duplicate without throwing", async () => {
    const results = await Promise.all([registerWithEmail(valid), registerWithEmail(valid)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)[0]).toEqual({ ok: false, error: "EMAIL_TAKEN" });
  });

  it.each([
    ["bad email", { ...valid, email: "not-an-email" }],
    ["short password", { ...valid, password: "short" }],
    ["long password", { ...valid, password: "x".repeat(129) }],
    ["empty name", { ...valid, name: "   " }],
    ["missing fields", {}],
  ])("rejects invalid input: %s", async (_label, input) => {
    expect(await registerWithEmail(input)).toEqual({ ok: false, error: "INVALID_INPUT" });
  });
});
