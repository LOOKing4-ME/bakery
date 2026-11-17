import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { verifySecret } from "@/lib/hash";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { seedAdmin, seedTestUser } from "./admin-seed";

describe("seedAdmin", () => {
  beforeEach(resetDatabase);

  it("creates an admin with a hashed password", async () => {
    const r = await seedAdmin({ email: "Admin@Example.MN", password: "very-secret-pass" });
    expect(r).toEqual({ ok: true, value: { created: true } });
    const admin = await db.user.findUniqueOrThrow({ where: { email: "admin@example.mn" } });
    expect(admin.isAdmin).toBe(true);
    expect(await verifySecret(admin.passwordHash!, "very-secret-pass")).toBe(true);
  });

  it("is idempotent and never changes an existing password", async () => {
    await seedAdmin({ email: "admin@example.mn", password: "very-secret-pass" });
    const r = await seedAdmin({ email: "admin@example.mn", password: "another-password" });
    expect(r).toEqual({ ok: true, value: { created: false } });
    expect(await db.user.count()).toBe(1);
    const admin = await db.user.findFirstOrThrow();
    expect(await verifySecret(admin.passwordHash!, "very-secret-pass")).toBe(true);
  });

  it("promotes an existing user to admin", async () => {
    await createUser({ email: "owner@example.mn" });
    const r = await seedAdmin({ email: "owner@example.mn", password: "very-secret-pass" });
    expect(r).toEqual({ ok: true, value: { created: false } });
    expect((await db.user.findFirstOrThrow()).isAdmin).toBe(true);
  });

  it("rejects missing or weak credentials", async () => {
    expect(await seedAdmin({ email: "", password: "very-secret-pass" })).toEqual({ ok: false, error: "INVALID_INPUT" });
    expect(await seedAdmin({ email: "a@example.mn", password: "short" })).toEqual({ ok: false, error: "INVALID_INPUT" });
    expect(await db.user.count()).toBe(0);
  });
});

describe("seedTestUser", () => {
  beforeEach(resetDatabase);

  it("creates a phone user who can log in, idempotently", async () => {
    expect(await seedTestUser({ phone: "9900 0001", password: "dev-password-1" })).toEqual({
      ok: true,
      value: { created: true },
    });
    expect(await seedTestUser({ phone: "+97699000001", password: "other-password" })).toEqual({
      ok: true,
      value: { created: false },
    });
    const user = await db.user.findUniqueOrThrow({ where: { phone: "+97699000001" } });
    expect(user.isAdmin).toBe(false);
    expect(await verifySecret(user.passwordHash!, "dev-password-1")).toBe(true);
  });

  it("rejects a bad phone or short password", async () => {
    expect((await seedTestUser({ phone: "1", password: "dev-password-1" })).ok).toBe(false);
    expect((await seedTestUser({ phone: "99000001", password: "short" })).ok).toBe(false);
  });
});
