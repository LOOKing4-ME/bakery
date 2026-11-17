import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { openBakery } from "./bakery";
import { createSession, validateSessionToken } from "./session";
import { toSessionUser } from "./authorize";

const valid = { name: " Сайхан Бялуу ", slug: "Saikhan-Byaluu", phone: "8811 2233" };

describe("openBakery", () => {
  beforeEach(resetDatabase);

  it("opens a draft bakery and makes the owner a baker", async () => {
    const { user } = await createUser();
    const r = await openBakery(user.id, valid);
    expect(r.ok).toBe(true);
    const bakery = await db.bakery.findFirstOrThrow();
    expect(bakery).toMatchObject({
      ownerId: user.id,
      name: "Сайхан Бялуу",
      slug: "saikhan-byaluu",
      phone: "+97688112233",
      status: "draft",
    });

    const { token } = await createSession(user.id);
    const session = await validateSessionToken(token);
    const sessionUser = toSessionUser(session!.user, session!.bakeryId);
    expect(sessionUser.bakeryId).toBe(bakery.id);
    expect(sessionUser.roles).toEqual(["customer", "baker"]);
  });

  it("allows one bakery per user", async () => {
    const { user } = await createUser();
    await openBakery(user.id, valid);
    expect(await openBakery(user.id, { ...valid, slug: "other-shop" })).toEqual({ ok: false, error: "ALREADY_OWNER" });
  });

  it("rejects a taken slug, case-insensitively", async () => {
    const a = await createUser();
    const b = await createUser();
    await openBakery(a.user.id, valid);
    expect(await openBakery(b.user.id, { ...valid, slug: "SAIKHAN-BYALUU" })).toEqual({ ok: false, error: "SLUG_TAKEN" });
  });

  it("handles concurrent opens with the same slug", async () => {
    const a = await createUser();
    const b = await createUser();
    const results = await Promise.all([openBakery(a.user.id, valid), openBakery(b.user.id, valid)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toEqual({ ok: false, error: "SLUG_TAKEN" });
  });

  it("handles a double submit by the same user", async () => {
    const { user } = await createUser();
    const results = await Promise.all([
      openBakery(user.id, valid),
      openBakery(user.id, { ...valid, slug: "second-shop" }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await db.bakery.count()).toBe(1);
  });

  it.each([
    ["reserved slug", { ...valid, slug: "admin" }, "SLUG_RESERVED"],
    ["bad slug", { ...valid, slug: "сайхан" }, "INVALID_SLUG"],
    ["bad phone", { ...valid, phone: "123" }, "INVALID_PHONE"],
    ["empty name", { ...valid, name: " " }, "INVALID_INPUT"],
    ["long name", { ...valid, name: "x".repeat(81) }, "INVALID_INPUT"],
  ])("rejects %s", async (_label, input, error) => {
    const { user } = await createUser();
    expect(await openBakery(user.id, input)).toEqual({ ok: false, error });
    expect(await db.bakery.count()).toBe(0);
  });
});
