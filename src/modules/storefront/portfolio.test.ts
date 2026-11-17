import sharp from "sharp";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { imageStore } from "@/lib/images/store";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { openBakery } from "../identity/bakery";
import {
  PORTFOLIO_LIMIT,
  addPortfolioItem,
  deletePortfolioItem,
  listPortfolio,
  portfolioEventTypes,
  updatePortfolioItem,
} from "./portfolio";

let png: Buffer;
const photo = async () => (png ??= await sharp({ create: { width: 64, height: 48, channels: 3, background: "#e9c46a" } }).png().toBuffer());

async function bakeryId() {
  const { user } = await createUser();
  const r = await openBakery(user.id, { name: "Сайхан", slug: `p-${user.id.slice(-8)}`, phone: "99112233" });
  if (!r.ok) throw new Error(r.error);
  return r.value.id;
}

describe("portfolio", () => {
  beforeEach(resetDatabase);

  it("adds a processed photo with its details and lists newest first", async () => {
    const id = await bakeryId();
    const first = await addPortfolioItem(id, await photo(), { eventType: "wedding", caption: " Хуримын торт ", sizeLabel: "3 давхар", approxPrice: "350000" });
    if (!first.ok) throw new Error(first.error);
    expect(first.value).toMatchObject({ caption: "Хуримын торт", eventType: "wedding", sizeLabel: "3 давхар", approxPrice: 350000 });
    expect(await imageStore().read(first.value.imageKey)).not.toBeNull();

    await addPortfolioItem(id, await photo(), { eventType: "birthday", sizeLabel: "", approxPrice: "" });
    const all = await listPortfolio(id);
    expect(all.map((p) => p.eventType)).toEqual(["birthday", "wedding"]);
    expect(all[0]).toMatchObject({ caption: "", sizeLabel: null, approxPrice: null });

    expect((await listPortfolio(id, "wedding")).map((p) => p.caption)).toEqual(["Хуримын торт"]);
    expect(await portfolioEventTypes(id)).toEqual(["birthday", "wedding"]); // platform order
  });

  it("edits details and deletes the photo with its file", async () => {
    const id = await bakeryId();
    const added = await addPortfolioItem(id, await photo(), { eventType: "kids" });
    if (!added.ok) throw new Error(added.error);
    expect((await updatePortfolioItem(id, added.value.id, { eventType: "anniversary", caption: "Ой" })).ok).toBe(true);
    expect((await listPortfolio(id))[0]).toMatchObject({ eventType: "anniversary", caption: "Ой" });

    expect((await deletePortfolioItem(id, added.value.id)).ok).toBe(true);
    expect(await listPortfolio(id)).toEqual([]);
    expect(await imageStore().read(added.value.imageKey)).toBeNull();
  });

  it(`stops at ${PORTFOLIO_LIMIT} photos`, async () => {
    const id = await bakeryId();
    const added = await addPortfolioItem(id, await photo(), { eventType: "other" });
    if (!added.ok) throw new Error(added.error);
    // Fill up to the limit without processing 30 images.
    await db.portfolioItem.createMany({
      data: Array.from({ length: PORTFOLIO_LIMIT - 1 }, () => ({ bakeryId: id, imageKey: added.value.imageKey, eventType: "other" as const })),
    });
    expect(await addPortfolioItem(id, await photo(), { eventType: "other" })).toEqual({ ok: false, error: "LIMIT_REACHED" });
    await imageStore().delete(added.value.imageKey);
  });

  it("refuses bad files and details without storing anything", async () => {
    const id = await bakeryId();
    expect(await addPortfolioItem(id, Buffer.from("<svg/>"), { eventType: "wedding" })).toEqual({ ok: false, error: "NOT_AN_IMAGE" });
    expect(await addPortfolioItem(id, await photo(), { eventType: "funeral" })).toEqual({ ok: false, error: "INVALID_INPUT" });
    expect(await addPortfolioItem(id, await photo(), { eventType: "wedding", caption: "x".repeat(201) })).toEqual({
      ok: false,
      error: "INVALID_INPUT",
    });
    expect(await addPortfolioItem(id, await photo(), { eventType: "wedding", approxPrice: "-1" })).toEqual({
      ok: false,
      error: "INVALID_INPUT",
    });
    expect(await db.portfolioItem.count()).toBe(0);
  });

  it("cannot edit or delete another bakery's photos", async () => {
    const mine = await bakeryId();
    const theirs = await bakeryId();
    const added = await addPortfolioItem(theirs, await photo(), { eventType: "wedding" });
    if (!added.ok) throw new Error(added.error);
    expect(await updatePortfolioItem(mine, added.value.id, { eventType: "other" })).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await deletePortfolioItem(mine, added.value.id)).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await imageStore().read(added.value.imageKey)).not.toBeNull();
    await deletePortfolioItem(theirs, added.value.id);
  });
});
