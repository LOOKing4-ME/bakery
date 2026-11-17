import { type Result, err, ok } from "@/lib/result";

// Pure pricing: no database, so the public calculator can run the same code in the browser.
// The server always recomputes the official price with this function; client totals are display only.

export type PricingConfig = {
  minLeadDays: number;
  sizes: { id: string; name: string; servings: number | null; basePrice: number }[];
  groups: {
    id: string;
    name: string;
    multi: boolean;
    options: { id: string; name: string; extraPrice: number }[];
  }[];
};

export type Selection = { sizeId: string; optionIds: string[] };

export type Quote = {
  sizeName: string;
  base: number;
  lines: { group: string; label: string; amount: number }[];
  total: number;
  minLeadDays: number;
};

export type QuoteError = "NO_PRICING" | "UNKNOWN_SIZE" | "UNKNOWN_OPTION" | "DUPLICATE_OPTION" | "TOO_MANY_IN_GROUP";

export function computeQuote(config: PricingConfig, selection: Selection): Result<Quote, QuoteError> {
  if (config.sizes.length === 0) return err("NO_PRICING");
  const size = config.sizes.find((s) => s.id === selection.sizeId);
  if (!size) return err("UNKNOWN_SIZE");

  const picked = new Set(selection.optionIds);
  if (picked.size !== selection.optionIds.length) return err("DUPLICATE_OPTION");

  const lines: Quote["lines"] = [];
  let matched = 0;
  for (const group of config.groups) {
    const inGroup = group.options.filter((o) => picked.has(o.id));
    if (!group.multi && inGroup.length > 1) return err("TOO_MANY_IN_GROUP");
    for (const option of inGroup) lines.push({ group: group.name, label: option.name, amount: option.extraPrice });
    matched += inGroup.length;
  }
  if (matched !== picked.size) return err("UNKNOWN_OPTION");

  const total = size.basePrice + lines.reduce((sum, l) => sum + l.amount, 0);
  return ok({ sizeName: size.name, base: size.basePrice, lines, total, minLeadDays: config.minLeadDays });
}
