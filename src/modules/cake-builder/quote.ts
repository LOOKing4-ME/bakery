import { type Result, err, ok } from "@/lib/result";
import { CATALOG, FLAVORS, KIND_LABEL, type Kind, LIMITS, OWN_PREFIX, SIZES } from "./catalog";

// The price of a cake built from a bakery's choices (SPEC-cake-builder.md). Pure: the browser shows it as the customer
// builds, the server runs it again on the request and keeps the result. Client prices and names are never trusted.

/** One of a bakery's choices, as stored (CakeChoice). */
export type ChoiceRow = { kind: Kind; key: string; name: string | null; hex: string | null; price: number; minGrams: number | null; active: boolean };

export type CakeSelection = {
  shape: string;
  size: string;
  tiers: string;
  flavor: string;
  color: string;
  /** Only with color "custom": the colour the customer asks for, "#rrggbb". */
  customColor?: string;
  decorations: string[];
  /** Written on the cake; empty for none. */
  text?: string;
};

export type QuoteLine = { group: string; label: string; amount: number };
/** Same shape as the old calculator's estimate, so orders, quotes and payments read it unchanged. */
export type CakeQuote = { sizeName: string; base: number; lines: QuoteLine[]; total: number };
export type QuoteError = "UNKNOWN_CHOICE" | "TIER_TOO_SMALL" | "TEXT_TOO_LONG" | "BAD_COLOR" | "DUPLICATE";

/** A choice's name: the catalog's, or the тогооч's own for their own flavours. */
export function labelOf(row: Pick<ChoiceRow, "kind" | "key" | "name">): string {
  if (row.key.startsWith(OWN_PREFIX)) return row.name ?? row.key;
  return CATALOG[row.kind][row.key]?.label ?? row.key;
}

/** The sponge colour in the cut. */
export function innerOf(row: Pick<ChoiceRow, "key" | "hex">): string {
  if (row.key.startsWith(OWN_PREFIX)) return row.hex ?? "#f3dfae";
  return FLAVORS[row.key as keyof typeof FLAVORS]?.inner ?? "#f3dfae";
}

export const gramsOf = (size: string) => SIZES[size as keyof typeof SIZES]?.grams ?? 0;

const HEX = /^#[0-9a-f]{6}$/i;

export function quoteCake(rows: ChoiceRow[], sel: CakeSelection): Result<CakeQuote, QuoteError> {
  const find = (kind: Kind, key: string) => rows.find((r) => r.kind === kind && r.key === key && r.active);

  const shape = find("shape", sel.shape);
  const size = find("size", sel.size);
  const tiers = find("tier", sel.tiers);
  const flavor = find("flavor", sel.flavor);
  const color = find("color", sel.color);
  // A size without a base price is not ready to sell (setup refuses it; this guards old rows).
  if (!shape || !size || size.price <= 0 || !tiers || !flavor || !color) return err("UNKNOWN_CHOICE");
  if (tiers.minGrams !== null && gramsOf(size.key) < tiers.minGrams) return err("TIER_TOO_SMALL");
  if (color.key === "custom" && !HEX.test(sel.customColor ?? "")) return err("BAD_COLOR");

  if (new Set(sel.decorations).size !== sel.decorations.length) return err("DUPLICATE");
  const decorations = sel.decorations.map((k) => find("decoration", k));
  if (decorations.some((d) => !d)) return err("UNKNOWN_CHOICE");

  const text = (sel.text ?? "").trim();
  if ([...text].length > LIMITS.writing) return err("TEXT_TOO_LONG");
  const writing = text ? find("writing", "text") : undefined;
  if (text && !writing) return err("UNKNOWN_CHOICE");

  const line = (row: ChoiceRow): QuoteLine => ({ group: KIND_LABEL[row.kind], label: labelOf(row), amount: row.price });
  const lines = [shape, tiers, flavor, color, ...(decorations as ChoiceRow[]), ...(writing ? [writing] : [])].map(line).filter((l) => l.amount > 0);
  const base = size.price;
  return ok({ sizeName: labelOf(size), base, lines, total: base + lines.reduce((s, l) => s + l.amount, 0) });
}
