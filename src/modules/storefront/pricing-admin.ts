import { z } from "zod";
import { db } from "@/lib/db";
import { type Result, err, ok } from "@/lib/result";

// Owner-side editing of custom cake pricing. Every query is scoped by bakeryId, so ids that belong to
// another bakery behave exactly like ids that do not exist.

export const PRICING_LIMITS = { sizes: 12, groups: 10, optionsPerGroup: 20, maxPrice: 10_000_000, maxLeadDays: 60 } as const;

export type PricingError = "INVALID_INPUT" | "NOT_FOUND" | "LIMIT_REACHED";

const name = z.string().trim().min(1).max(60);
const price = z.coerce.number().int().min(0).max(PRICING_LIMITS.maxPrice);
const servings = z
  .union([z.literal(""), z.coerce.number().int().min(1).max(500)])
  .optional()
  .transform((v) => (v === "" || v === undefined ? null : v));

const sizeInput = z.object({ name, servings, basePrice: price });
const groupInput = z.object({ name, multi: z.coerce.boolean().default(false) });
const optionInput = z.object({ name, extraPrice: price });

type Dir = "up" | "down";

async function nextPosition(rows: { position: number }[]) {
  return rows.reduce((max, r) => Math.max(max, r.position), 0) + 1;
}

/** Swaps an item with its neighbour in display order. */
async function move<T extends { id: string; position: number }>(
  items: T[],
  id: string,
  dir: Dir,
  save: (id: string, position: number) => Promise<unknown>,
): Promise<Result<void, PricingError>> {
  const sorted = [...items].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
  const i = sorted.findIndex((x) => x.id === id);
  if (i < 0) return err("NOT_FOUND");
  const j = dir === "up" ? i - 1 : i + 1;
  if (j < 0 || j >= sorted.length) return ok(undefined);
  // Re-number everything so equal positions from older rows cannot block a swap.
  [sorted[i], sorted[j]] = [sorted[j], sorted[i]];
  await db.$transaction(sorted.map((x, k) => save(x.id, k + 1) as never));
  return ok(undefined);
}

// ---------- sizes ----------

export async function addSize(bakeryId: string, input: unknown): Promise<Result<void, PricingError>> {
  const parsed = sizeInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  const existing = await db.cakeSize.findMany({ where: { bakeryId }, select: { position: true } });
  if (existing.length >= PRICING_LIMITS.sizes) return err("LIMIT_REACHED");
  await db.cakeSize.create({ data: { bakeryId, ...parsed.data, position: await nextPosition(existing) } });
  return ok(undefined);
}

export async function updateSize(bakeryId: string, sizeId: string, input: unknown): Promise<Result<void, PricingError>> {
  const parsed = sizeInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  const { count } = await db.cakeSize.updateMany({ where: { id: sizeId, bakeryId }, data: parsed.data });
  return count === 1 ? ok(undefined) : err("NOT_FOUND");
}

export async function deleteSize(bakeryId: string, sizeId: string): Promise<Result<void, PricingError>> {
  const { count } = await db.cakeSize.deleteMany({ where: { id: sizeId, bakeryId } });
  return count === 1 ? ok(undefined) : err("NOT_FOUND");
}

export async function moveSize(bakeryId: string, sizeId: string, dir: Dir) {
  const items = await db.cakeSize.findMany({ where: { bakeryId }, select: { id: true, position: true } });
  return move(items, sizeId, dir, (id, position) => db.cakeSize.update({ where: { id }, data: { position } }));
}

// ---------- groups ----------

export async function addGroup(bakeryId: string, input: unknown): Promise<Result<void, PricingError>> {
  const parsed = groupInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  const existing = await db.optionGroup.findMany({ where: { bakeryId }, select: { position: true } });
  if (existing.length >= PRICING_LIMITS.groups) return err("LIMIT_REACHED");
  await db.optionGroup.create({ data: { bakeryId, ...parsed.data, position: await nextPosition(existing) } });
  return ok(undefined);
}

export async function updateGroup(bakeryId: string, groupId: string, input: unknown): Promise<Result<void, PricingError>> {
  const parsed = groupInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  const { count } = await db.optionGroup.updateMany({ where: { id: groupId, bakeryId }, data: parsed.data });
  return count === 1 ? ok(undefined) : err("NOT_FOUND");
}

/** Deleting a group deletes its options (cascade). */
export async function deleteGroup(bakeryId: string, groupId: string): Promise<Result<void, PricingError>> {
  const { count } = await db.optionGroup.deleteMany({ where: { id: groupId, bakeryId } });
  return count === 1 ? ok(undefined) : err("NOT_FOUND");
}

export async function moveGroup(bakeryId: string, groupId: string, dir: Dir) {
  const items = await db.optionGroup.findMany({ where: { bakeryId }, select: { id: true, position: true } });
  return move(items, groupId, dir, (id, position) => db.optionGroup.update({ where: { id }, data: { position } }));
}

// ---------- options ----------

export async function addOption(bakeryId: string, groupId: string, input: unknown): Promise<Result<void, PricingError>> {
  const parsed = optionInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  const group = await db.optionGroup.findFirst({
    where: { id: groupId, bakeryId },
    select: { options: { select: { position: true } } },
  });
  if (!group) return err("NOT_FOUND");
  if (group.options.length >= PRICING_LIMITS.optionsPerGroup) return err("LIMIT_REACHED");
  await db.cakeOption.create({ data: { groupId, ...parsed.data, position: await nextPosition(group.options) } });
  return ok(undefined);
}

export async function updateOption(bakeryId: string, optionId: string, input: unknown): Promise<Result<void, PricingError>> {
  const parsed = optionInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  const { count } = await db.cakeOption.updateMany({ where: { id: optionId, group: { bakeryId } }, data: parsed.data });
  return count === 1 ? ok(undefined) : err("NOT_FOUND");
}

export async function deleteOption(bakeryId: string, optionId: string): Promise<Result<void, PricingError>> {
  const { count } = await db.cakeOption.deleteMany({ where: { id: optionId, group: { bakeryId } } });
  return count === 1 ? ok(undefined) : err("NOT_FOUND");
}

// ---------- lead time ----------

export async function setMinLeadDays(bakeryId: string, input: unknown): Promise<Result<void, PricingError>> {
  const parsed = z.coerce.number().int().min(0).max(PRICING_LIMITS.maxLeadDays).safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  await db.storefrontProfile.upsert({
    where: { bakeryId },
    create: { bakeryId, minLeadDays: parsed.data },
    update: { minLeadDays: parsed.data },
  });
  return ok(undefined);
}
