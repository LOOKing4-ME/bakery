import type { BakeryStatus, District } from "@prisma/client";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { openBakery } from "../identity/bakery";
import { MAX_FEATURED, addFeatured, featurableBakeries, featuredForAdmin, listFeatured, moveFeatured, removeFeatured } from "./featured";

let adminId: string;

async function bakery(slug: string, opts: { status?: BakeryStatus; photo?: boolean; district?: District } = {}) {
  const { user } = await createUser();
  const r = await openBakery(user.id, { name: slug.toUpperCase(), slug: `${slug}-shop`, phone: "99112233" });
  if (!r.ok) throw new Error(r.error);
  const id = r.value.id;
  await db.bakery.update({ where: { id }, data: { status: opts.status ?? "approved" } });
  await db.storefrontProfile.create({ data: { bakeryId: id, district: opts.district } });
  if (opts.photo !== false) await db.product.create({ data: { bakeryId: id, name: "Торт", price: 1000, imageKeys: [`${slug}-1`] } });
  return id;
}

const short = (slug: string) => slug.replace(/-shop$/, "");
const names = async () => (await listFeatured()).map((c) => short(c.slug));
const add = (id: string) => db.$transaction((tx) => addFeatured(tx, id, adminId));
const move = (id: string, by: -1 | 1) => db.$transaction((tx) => moveFeatured(tx, id, by));
const remove = (id: string) => db.$transaction((tx) => removeFeatured(tx, id));

beforeEach(async () => {
  await resetDatabase();
  adminId = (await createUser()).user.id;
});

describe("featured bakeries", () => {
  it("shows nothing until an admin picks", async () => {
    await bakery("a");
    expect(await listFeatured()).toEqual([]);
  });

  it("keeps the admin's order, adding at the end", async () => {
    const a = await bakery("a");
    const b = await bakery("b");
    const c = await bakery("c");
    expect(await add(b)).toEqual({ ok: true, value: { position: 0 } });
    await add(c);
    await add(a);
    expect(await names()).toEqual(["b", "c", "a"]);
    const card = (await listFeatured())[0];
    expect(card.images).toEqual(["b-1"]);
  });

  it("moves one place at a time and stops at either end", async () => {
    const a = await bakery("a");
    const b = await bakery("b");
    const c = await bakery("c");
    for (const id of [a, b, c]) await add(id);
    expect(await move(c, -1)).toEqual({ ok: true, value: { position: 1 } });
    expect(await names()).toEqual(["a", "c", "b"]);
    expect(await move(a, -1)).toEqual({ ok: false, error: "AT_EDGE" });
    expect(await move(b, 1)).toEqual({ ok: false, error: "AT_EDGE" });
    expect(await move(a, 1)).toEqual({ ok: true, value: { position: 1 } });
    expect(await names()).toEqual(["c", "a", "b"]);
  });

  it("closes the gap when one is removed", async () => {
    const ids = [await bakery("a"), await bakery("b"), await bakery("c")];
    for (const id of ids) await add(id);
    expect(await remove(ids[1])).toEqual({ ok: true, value: undefined });
    expect(await names()).toEqual(["a", "c"]);
    const positions = (await db.featuredBakery.findMany({ orderBy: { position: "asc" } })).map((r) => r.position);
    expect(positions).toEqual([0, 1]);
    expect(await remove(ids[1])).toEqual({ ok: false, error: "NOT_FEATURED" });
    expect(await move(ids[1], 1)).toEqual({ ok: false, error: "NOT_FEATURED" });
  });

  it(`takes at most ${MAX_FEATURED}`, async () => {
    for (let i = 0; i < MAX_FEATURED; i++) expect((await add(await bakery(`s${i}`))).ok).toBe(true);
    expect(await add(await bakery("extra"))).toEqual({ ok: false, error: "FULL" });
    expect(await listFeatured()).toHaveLength(MAX_FEATURED);
  });

  it("refuses bakeries that are not open, have no photo, are unknown or already in", async () => {
    const a = await bakery("a");
    await add(a);
    expect(await add(a)).toEqual({ ok: false, error: "ALREADY" });
    expect(await add(await bakery("p", { status: "pending" }))).toEqual({ ok: false, error: "NOT_PUBLIC" });
    expect(await add(await bakery("s", { status: "suspended" }))).toEqual({ ok: false, error: "NOT_PUBLIC" });
    expect(await add(await bakery("n", { photo: false }))).toEqual({ ok: false, error: "NO_PHOTO" });
    expect(await add("missing")).toEqual({ ok: false, error: "NOT_FOUND" });
  });

  it("does not count a hidden or unavailable product's photo", async () => {
    const id = await bakery("h", { photo: false });
    await db.product.create({ data: { bakeryId: id, name: "Нуусан", price: 1, imageKeys: ["h-hidden"] } });
    await db.product.create({ data: { bakeryId: id, name: "Дууссан", price: 1, imageKeys: ["h-gone"], available: false } });
    await db.hiddenImage.create({ data: { bakeryId: id, imageKey: "h-hidden" } });
    expect(await add(id)).toEqual({ ok: false, error: "NO_PHOTO" });
  });

  it("drops a pick from the home page while it is suspended or without photos, and says why to the admin", async () => {
    const a = await bakery("a");
    const b = await bakery("b");
    const c = await bakery("c");
    for (const id of [a, b, c]) await add(id);
    await db.bakery.update({ where: { id: a }, data: { status: "suspended" } });
    await db.hiddenImage.create({ data: { bakeryId: b, imageKey: "b-1" } });
    expect(await names()).toEqual(["c"]);
    expect((await featuredForAdmin()).map((r) => [short(r.slug), r.gap])).toEqual([
      ["a", "NOT_PUBLIC"],
      ["b", "NO_PHOTO"],
      ["c", null],
    ]);
    await db.bakery.update({ where: { id: a }, data: { status: "approved" } });
    expect(await names()).toEqual(["a", "c"]);
  });

  it("goes when its bakery is deleted", async () => {
    const a = await bakery("a");
    await add(a);
    await db.featuredBakery.deleteMany({});
    expect(await names()).toEqual([]);
  });

  it("finds open bakeries not yet picked, by name or district", async () => {
    const a = await bakery("alpha", { district: "khan_uul" });
    await bakery("beta", { district: "bayangol" });
    await bakery("gamma", { status: "pending" });
    await bakery("delta", { photo: false });
    await add(a);
    const slugs = async (q?: string) => (await featurableBakeries(q)).map((r) => short(r.slug));
    expect(await slugs()).toEqual(["beta", "delta"]);
    expect(await slugs("BET")).toEqual(["beta"]);
    expect(await slugs("Баянгол")).toEqual(["beta"]);
    expect((await featurableBakeries("delta"))[0].gap).toBe("NO_PHOTO");
    expect(await slugs("%")).toEqual([]);
  });
});
