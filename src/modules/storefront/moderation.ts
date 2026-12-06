import { db } from "@/lib/db";
import type { DbClient } from "@/lib/db-client";
import { type Result, err, ok } from "@/lib/result";

// Admin moderation of a bakery's images. Hiding never deletes the file (only the owner can);
// it removes the image from every public place, including /media.

export type ImageKind = "logo" | "cover" | "portfolio" | "product";
export type BakeryImage = { key: string; kind: ImageKind; label: string; hidden: boolean };

/** Every image a bakery shows publicly, with whether an admin has hidden it. */
export async function listBakeryImages(bakeryId: string, tx: DbClient = db): Promise<BakeryImage[]> {
  const [profile, portfolio, products, hidden] = await Promise.all([
    tx.storefrontProfile.findUnique({ where: { bakeryId }, select: { logoKey: true, coverKey: true } }),
    tx.portfolioItem.findMany({ where: { bakeryId }, orderBy: { createdAt: "desc" }, select: { imageKey: true, caption: true } }),
    tx.product.findMany({ where: { bakeryId }, orderBy: { position: "asc" }, select: { name: true, imageKeys: true } }),
    hiddenKeys(bakeryId, tx),
  ]);
  const images: Omit<BakeryImage, "hidden">[] = [
    ...(profile?.logoKey ? [{ key: profile.logoKey, kind: "logo" as const, label: "Лого" }] : []),
    ...(profile?.coverKey ? [{ key: profile.coverKey, kind: "cover" as const, label: "Нүүр зураг" }] : []),
    ...portfolio.map((p) => ({ key: p.imageKey, kind: "portfolio" as const, label: p.caption || "Портфолио" })),
    ...products.flatMap((p) => p.imageKeys.map((key) => ({ key, kind: "product" as const, label: p.name }))),
  ];
  return images.map((i) => ({ ...i, hidden: hidden.has(i.key) }));
}

/** Hides or shows one of this bakery's images. Keys of other bakeries (or none) are NOT_FOUND. */
export async function setImageHidden(
  bakeryId: string,
  key: string,
  hidden: boolean,
  tx: DbClient = db,
): Promise<Result<{ changed: boolean }, "NOT_FOUND">> {
  const images = await listBakeryImages(bakeryId, tx);
  const image = images.find((i) => i.key === key);
  if (!image) return err("NOT_FOUND");
  if (image.hidden === hidden) return ok({ changed: false });
  if (hidden) await tx.hiddenImage.create({ data: { imageKey: key, bakeryId } });
  else await tx.hiddenImage.delete({ where: { imageKey: key } });
  return ok({ changed: true });
}

export async function hiddenKeys(bakeryId: string, tx: DbClient = db): Promise<Set<string>> {
  const rows = await tx.hiddenImage.findMany({ where: { bakeryId }, select: { imageKey: true } });
  return new Set(rows.map((r) => r.imageKey));
}

export async function isImageHidden(key: string): Promise<boolean> {
  return (await db.hiddenImage.count({ where: { imageKey: key } })) > 0;
}

/** Called when an owner deletes or replaces images: the hide marker goes with the file. */
export async function forgetHidden(keys: string[]): Promise<void> {
  if (keys.length) await db.hiddenImage.deleteMany({ where: { imageKey: { in: keys } } });
}
