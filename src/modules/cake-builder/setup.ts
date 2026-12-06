import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { type Result, err, ok } from "@/lib/result";
import { type Kind, LIMITS, OWN_PREFIX, isCatalogKey } from "./catalog";
import { type ChoiceRow, gramsOf } from "./quote";

// A тогооч's cake choices (SPEC-cake-builder.md): which catalog entries they make and what they add to the price.
// Unticking keeps the row (active = false) so its price comes back when ticked again; orders keep their own snapshot.

export type SetupError = "INVALID_INPUT" | "UNKNOWN_KEY" | "NO_BASE_PRICE" | "TOO_MANY";

/** Every choice a bakery has saved, ticked or not, in catalog order. */
export function listChoices(bakeryId: string): Promise<(ChoiceRow & { id: string })[]> {
  return db.cakeChoice.findMany({
    where: { bakeryId },
    orderBy: [{ kind: "asc" }, { position: "asc" }, { key: "asc" }],
    select: { id: true, kind: true, key: true, name: true, hex: true, price: true, minGrams: true, active: true },
  });
}

const entries = z
  .array(
    z.object({
      key: z.string().min(1).max(60),
      on: z.boolean(),
      price: z.number().int().min(0).max(LIMITS.price),
      minGrams: z.number().int().min(1).max(20_000).nullable().default(null),
    }),
  )
  .max(40);

/** Saves one kind's ticks and prices. A ticked size needs a base price above zero. */
export async function saveKind(bakeryId: string, kind: Kind, input: unknown): Promise<Result<void, SetupError>> {
  const parsed = entries.safeParse(input);
  if (!parsed.success || new Set(parsed.data.map((e) => e.key)).size !== parsed.data.length) return err("INVALID_INPUT");
  const own = new Set(
    (await db.cakeChoice.findMany({ where: { bakeryId, kind, key: { startsWith: OWN_PREFIX } }, select: { key: true } })).map((r) => r.key),
  );
  for (const e of parsed.data) {
    if (!isCatalogKey(kind, e.key) && !own.has(e.key)) return err("UNKNOWN_KEY");
    if (kind === "size" && e.on && e.price <= 0) return err("NO_BASE_PRICE");
  }
  await db.$transaction(
    parsed.data.map((e, position) => {
      const minGrams = kind === "tier" ? e.minGrams : null;
      return db.cakeChoice.upsert({
        where: { bakeryId_kind_key: { bakeryId, kind, key: e.key } },
        create: { bakeryId, kind, key: e.key, price: e.price, minGrams, active: e.on, position },
        update: { price: e.price, minGrams, active: e.on, position },
      });
    }),
  );
  return ok(undefined);
}

const ownFlavor = z.object({
  name: z.string().trim().min(1).max(LIMITS.ownFlavorName),
  hex: z.string().regex(/^#[0-9a-f]{6}$/i),
  price: z.number().int().min(0).max(LIMITS.price),
});

/** A flavour the catalog lacks, with the colour of its sponge. At most ten per bakery. */
export async function addOwnFlavor(bakeryId: string, input: unknown): Promise<Result<{ key: string }, SetupError>> {
  const parsed = ownFlavor.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  const count = await db.cakeChoice.count({ where: { bakeryId, kind: "flavor", key: { startsWith: OWN_PREFIX } } });
  if (count >= LIMITS.ownFlavors) return err("TOO_MANY");
  const key = `${OWN_PREFIX}${randomUUID().slice(0, 8)}`;
  await db.cakeChoice.create({ data: { bakeryId, kind: "flavor", key, name: parsed.data.name, hex: parsed.data.hex, price: parsed.data.price, position: 100 + count } });
  return ok({ key });
}

/** What is missing before customers can build a cake here; empty when ready. */
export function missingFor(rows: ChoiceRow[]): Kind[] {
  const on = rows.filter((r) => r.active);
  const sizes = on.filter((r) => r.kind === "size" && r.price > 0);
  const biggest = Math.max(0, ...sizes.map((s) => gramsOf(s.key)));
  const has = (kind: Kind) => on.some((r) => r.kind === kind);
  const missing: Kind[] = [];
  if (!has("shape")) missing.push("shape");
  if (sizes.length === 0) missing.push("size");
  // A tier counts only if some ticked size is heavy enough for it.
  if (!on.some((r) => r.kind === "tier" && (r.minGrams ?? 0) <= biggest)) missing.push("tier");
  if (!has("flavor")) missing.push("flavor");
  if (!has("color")) missing.push("color");
  return missing;
}

/** Whether the bakery's "Өөрийн торт бүтээх" is open: it takes custom cakes and has the essentials ticked. */
export async function cakeReady(bakeryId: string): Promise<boolean> {
  const profile = await db.storefrontProfile.findUnique({ where: { bakeryId }, select: { customCakes: true } });
  if (profile && !profile.customCakes) return false;
  return missingFor(await listChoices(bakeryId)).length === 0;
}

/** How many days ahead a custom cake must be ordered (the old calculator's setting, moved here). */
export async function setLeadDays(bakeryId: string, input: unknown): Promise<Result<void, SetupError>> {
  const parsed = z.coerce.number().int().min(0).max(60).safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  await db.storefrontProfile.upsert({ where: { bakeryId }, create: { bakeryId, minLeadDays: parsed.data }, update: { minLeadDays: parsed.data } });
  return ok(undefined);
}

/** Whether the bakery takes custom cakes at all; off hides «Өөрийн торт бүтээх» but keeps every tick and price. */
export async function setCustomCakes(bakeryId: string, on: boolean): Promise<void> {
  await db.storefrontProfile.upsert({ where: { bakeryId }, create: { bakeryId, customCakes: on }, update: { customCakes: on } });
}
