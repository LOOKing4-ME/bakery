import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { verifySecret } from "@/lib/hash";
import { resetDatabase } from "../../../test/db";
import { createEmailUser } from "../../../test/factories";
import { seedAdmin } from "./admin-seed";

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
    await createEmailUser({ email: "owner@example.mn" });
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
