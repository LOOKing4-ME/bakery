import type { BakeryStatus } from "@prisma/client";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { ADMIN_PAGE_SIZE, adminQueueCounts, listBakeriesForAdmin } from "./admin-list";
import { openBakery } from "./bakery";

let clock = Date.parse("2026-11-01T00:00:00Z");

async function bakery(slug: string, name: string, status: BakeryStatus, bankVerified = false) {
  const { user } = await createUser();
  const r = await openBakery(user.id, { name, slug, phone: "99112233" });
  if (!r.ok) throw new Error(r.error);
  clock += 60_000; // distinct, increasing creation times
  await db.bakery.update({ where: { id: r.value.id }, data: { status, bankVerified, createdAt: new Date(clock) } });
}

describe("admin bakery lists", () => {
  beforeEach(resetDatabase);

  it("counts and lists the two queues, oldest first", async () => {
    await bakery("p-old", "Хуучин", "pending");
    await bakery("p-new", "Шинэ", "pending");
    await bakery("a-changed", "Данс сольсон", "approved", false);
    await bakery("a-ok", "Хэвийн", "approved", true);
    await bakery("draft-1", "Ноорог", "draft");

    expect(await adminQueueCounts()).toEqual({ review: 2, reverify: 1 });
    expect((await listBakeriesForAdmin({ queue: "review" })).items.map((b) => b.slug)).toEqual(["p-old", "p-new"]);
    expect((await listBakeriesForAdmin({ queue: "reverify" })).items.map((b) => b.slug)).toEqual(["a-changed"]);
  });

  it("lists everything newest first, by status and by name or slug", async () => {
    await bakery("saikhan", "Сайхан Бялуу", "approved", true);
    await bakery("tsetseg", "Цэцэг Торт", "suspended");
    await bakery("nomin", "Номин", "pending");

    expect((await listBakeriesForAdmin({})).items.map((b) => b.slug)).toEqual(["nomin", "tsetseg", "saikhan"]);
    expect((await listBakeriesForAdmin({ status: "suspended" })).items.map((b) => b.slug)).toEqual(["tsetseg"]);
    expect((await listBakeriesForAdmin({ q: "бялуу" })).items.map((b) => b.slug)).toEqual(["saikhan"]); // case-insensitive name
    expect((await listBakeriesForAdmin({ q: "TSET" })).items.map((b) => b.slug)).toEqual(["tsetseg"]); // slug
    expect((await listBakeriesForAdmin({ q: "   " })).total).toBe(3);
  });

  it(`pages by ${ADMIN_PAGE_SIZE}`, async () => {
    for (let i = 0; i < ADMIN_PAGE_SIZE + 3; i++) await bakery(`shop-${i}`, `Shop ${i}`, "pending");
    const p2 = await listBakeriesForAdmin({ queue: "review", page: 2 });
    expect(p2).toMatchObject({ total: ADMIN_PAGE_SIZE + 3, page: 2, pageCount: 2 });
    expect(p2.items).toHaveLength(3);
  });
});
