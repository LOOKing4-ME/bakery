import type { Product } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { type UploadError, processUpload } from "@/lib/images/process";
import { imageStore } from "@/lib/images/store";
import { type Result, err, ok } from "@/lib/result";
import { forgetHidden, hiddenKeys } from "./moderation";

export const PRODUCT_LIMITS = { products: 50, imagesPerProduct: 4 } as const;

export type ProductError = "INVALID_INPUT" | "NOT_FOUND" | "LIMIT_REACHED" | "TOO_MANY_IMAGES" | UploadError;

const productInput = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(1000).default(""),
  price: z.coerce.number().int().min(1).max(10_000_000),
  leadDays: z.coerce.number().int().min(0).max(60).default(0),
  available: z.coerce.boolean().default(true),
});

/**
 * Owner view (everything) or public view (`availableOnly`: available products, without images an
 * admin hid), in display order.
 */
export async function listProducts(bakeryId: string, opts: { availableOnly?: boolean } = {}): Promise<Product[]> {
  const products = await db.product.findMany({
    where: { bakeryId, ...(opts.availableOnly ? { available: true } : {}) },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  });
  if (!opts.availableOnly) return products;
  const hidden = await hiddenKeys(bakeryId);
  return products.map((p) => ({ ...p, imageKeys: p.imageKeys.filter((k) => !hidden.has(k)) }));
}

/**
 * One product by id, for the custom-order module. It still has to check that the product is
 * available and its bakery approved before taking an order.
 */
export function getProduct(productId: string): Promise<Product | null> {
  return db.product.findUnique({ where: { id: productId } });
}

/** Processes every image first; if any fails, nothing is stored. */
async function storeImages(files: Uint8Array[]): Promise<Result<string[], UploadError>> {
  const processed = [];
  for (const f of files) {
    const r = await processUpload(f);
    if (!r.ok) return r;
    processed.push(r.value.bytes);
  }
  const store = imageStore();
  return ok(await Promise.all(processed.map((bytes) => store.put(bytes))));
}

const deleteImages = (keys: string[]) => Promise.all(keys.map((k) => imageStore().delete(k)));

export async function addProduct(
  bakeryId: string,
  input: unknown,
  images: Uint8Array[] = [],
): Promise<Result<Product, ProductError>> {
  const parsed = productInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  if (images.length > PRODUCT_LIMITS.imagesPerProduct) return err("TOO_MANY_IMAGES");
  const count = await db.product.count({ where: { bakeryId } });
  if (count >= PRODUCT_LIMITS.products) return err("LIMIT_REACHED");

  const stored = await storeImages(images);
  if (!stored.ok) return stored;
  try {
    return ok(await db.product.create({ data: { bakeryId, ...parsed.data, imageKeys: stored.value, position: count + 1 } }));
  } catch (e) {
    await deleteImages(stored.value);
    throw e;
  }
}

export async function updateProduct(bakeryId: string, id: string, input: unknown): Promise<Result<void, ProductError>> {
  const parsed = productInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  const { count } = await db.product.updateMany({ where: { id, bakeryId }, data: parsed.data });
  return count === 1 ? ok(undefined) : err("NOT_FOUND");
}

export async function addProductImages(bakeryId: string, id: string, images: Uint8Array[]): Promise<Result<void, ProductError>> {
  const product = await db.product.findFirst({ where: { id, bakeryId }, select: { imageKeys: true } });
  if (!product) return err("NOT_FOUND");
  if (images.length === 0) return err("EMPTY");
  if (product.imageKeys.length + images.length > PRODUCT_LIMITS.imagesPerProduct) return err("TOO_MANY_IMAGES");
  const stored = await storeImages(images);
  if (!stored.ok) return stored;
  await db.product.update({ where: { id }, data: { imageKeys: { push: stored.value } } });
  return ok(undefined);
}

export async function removeProductImage(bakeryId: string, id: string, key: string): Promise<Result<void, ProductError>> {
  const product = await db.product.findFirst({ where: { id, bakeryId }, select: { imageKeys: true } });
  if (!product || !product.imageKeys.includes(key)) return err("NOT_FOUND");
  await db.product.update({ where: { id }, data: { imageKeys: product.imageKeys.filter((k) => k !== key) } });
  await Promise.all([imageStore().delete(key), forgetHidden([key])]);
  return ok(undefined);
}

export async function deleteProduct(bakeryId: string, id: string): Promise<Result<void, ProductError>> {
  const product = await db.product.findFirst({ where: { id, bakeryId }, select: { imageKeys: true } });
  if (!product) return err("NOT_FOUND");
  await db.product.delete({ where: { id } });
  await Promise.all([deleteImages(product.imageKeys), forgetHidden(product.imageKeys)]);
  return ok(undefined);
}
