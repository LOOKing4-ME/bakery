import type { District } from "@prisma/client";
import { db } from "@/lib/db";
import type { DbClient } from "@/lib/db-client";
import { type Result, err, ok } from "@/lib/result";
import { type BakeryCard, CARD_SELECT, escapeLike, toCards } from "./discovery";
import { DISTRICTS } from "./labels";

// The home page's "Санал болгож буй" (SPEC-design-v2.md). An admin picks up to 8 bakeries and their order; the home
// page shows only those that are open and have a photo to show, so a bakery that is suspended or loses its last
// photo drops out by itself and comes back when it is fine again.

export const MAX_FEATURED = 8;

/** Why a picked bakery is not on the home page right now. */
export type FeaturedGap = "NOT_PUBLIC" | "NO_PHOTO";

export type FeaturedRow = BakeryCard & { gap: FeaturedGap | null };

export type FeatureError = "NOT_FOUND" | "NOT_PUBLIC" | "NO_PHOTO" | "FULL" | "ALREADY" | "NOT_FEATURED" | "AT_EDGE";

const gapOf = (status: string, card: BakeryCard): FeaturedGap | null =>
  status !== "approved" ? "NOT_PUBLIC" : card.images.length === 0 ? "NO_PHOTO" : null;

async function pickedRows(tx: DbClient = db) {
  const picked = await tx.featuredBakery.findMany({
    orderBy: { position: "asc" },
    select: { bakery: { select: { ...CARD_SELECT, status: true } } },
  });
  const bakeries = picked.map((p) => p.bakery);
  const cards = await toCards(bakeries);
  return cards.map((card, i) => ({ ...card, gap: gapOf(bakeries[i].status, card) }));
}

/** The home page's carousel: the admin's picks in order, only those that can be shown. Two queries. */
export async function listFeatured(): Promise<BakeryCard[]> {
  return (await pickedRows()).filter((r) => r.gap === null).map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => k !== "gap")) as BakeryCard);
}

/** The admin's list, with the reason any of them is not on the home page. */
export const featuredForAdmin = (): Promise<FeaturedRow[]> => pickedRows();

/** Open bakeries not yet picked, matching a name or district, for the admin's "add" search. */
export async function featurableBakeries(q = "", take = 20): Promise<FeaturedRow[]> {
  const text = q.trim().slice(0, 80).toLowerCase();
  const districts = text ? (Object.entries(DISTRICTS) as [District, string][]).filter(([, label]) => label.toLowerCase().includes(text)).map(([code]) => code) : [];
  const rows = await db.bakery.findMany({
    where: {
      status: "approved",
      featured: null,
      ...(text
        ? {
            OR: [
              { name: { contains: escapeLike(text), mode: "insensitive" as const } },
              ...(districts.length ? [{ storefront: { district: { in: districts } } }] : []),
            ],
          }
        : {}),
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take,
    select: { ...CARD_SELECT, status: true },
  });
  const cards = await toCards(rows);
  return cards.map((card, i) => ({ ...card, gap: gapOf(rows[i].status, card) }));
}

/** Puts the numbers back to 0, 1, 2 … in the current order. */
async function renumber(tx: DbClient) {
  const rows = await tx.featuredBakery.findMany({ orderBy: [{ position: "asc" }, { addedAt: "asc" }], select: { bakeryId: true, position: true } });
  for (const [i, r] of rows.entries()) {
    if (r.position !== i) await tx.featuredBakery.update({ where: { bakeryId: r.bakeryId }, data: { position: i } });
  }
}

/** Adds an open bakery with a photo at the end. Run inside the caller's transaction, with its audit row. */
export async function addFeatured(tx: DbClient, bakeryId: string, adminId: string): Promise<Result<{ position: number }, FeatureError>> {
  const bakery = await tx.bakery.findUnique({ where: { id: bakeryId }, select: { ...CARD_SELECT, status: true, featured: { select: { bakeryId: true } } } });
  if (!bakery) return err("NOT_FOUND");
  if (bakery.featured) return err("ALREADY");
  const [card] = await toCards([bakery]);
  const gap = gapOf(bakery.status, card);
  if (gap) return err(gap);
  const count = await tx.featuredBakery.count();
  if (count >= MAX_FEATURED) return err("FULL");
  await tx.featuredBakery.create({ data: { bakeryId, position: count, addedById: adminId } });
  return ok({ position: count });
}

export async function removeFeatured(tx: DbClient, bakeryId: string): Promise<Result<void, FeatureError>> {
  const removed = await tx.featuredBakery.deleteMany({ where: { bakeryId } });
  if (removed.count === 0) return err("NOT_FEATURED");
  await renumber(tx);
  return ok(undefined);
}

/** Swaps a bakery with its neighbour: -1 moves it towards the front. */
export async function moveFeatured(tx: DbClient, bakeryId: string, by: -1 | 1): Promise<Result<{ position: number }, FeatureError>> {
  const rows = await tx.featuredBakery.findMany({ orderBy: [{ position: "asc" }, { addedAt: "asc" }], select: { bakeryId: true } });
  const i = rows.findIndex((r) => r.bakeryId === bakeryId);
  if (i < 0) return err("NOT_FEATURED");
  const j = i + by;
  if (j < 0 || j >= rows.length) return err("AT_EDGE");
  await tx.featuredBakery.update({ where: { bakeryId: rows[i].bakeryId }, data: { position: j } });
  await tx.featuredBakery.update({ where: { bakeryId: rows[j].bakeryId }, data: { position: i } });
  return ok({ position: j });
}
