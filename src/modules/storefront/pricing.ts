import { z } from "zod";
import { db } from "@/lib/db";
import { type Result, err } from "@/lib/result";
import { getStorefrontProfile } from "./profile";
import { type PricingConfig, type Quote, type QuoteError, computeQuote } from "./quote";

/** A bakery's custom-cake pricing in display order. */
export async function getPricingConfig(bakeryId: string): Promise<PricingConfig> {
  const [sizes, groups, profile] = await Promise.all([
    db.cakeSize.findMany({
      where: { bakeryId },
      orderBy: [{ position: "asc" }, { id: "asc" }],
      select: { id: true, name: true, servings: true, basePrice: true },
    }),
    db.optionGroup.findMany({
      where: { bakeryId },
      orderBy: [{ position: "asc" }, { id: "asc" }],
      select: {
        id: true,
        name: true,
        multi: true,
        options: { orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, name: true, extraPrice: true } },
      },
    }),
    getStorefrontProfile(bakeryId),
  ]);
  return { sizes, groups, minLeadDays: profile.minLeadDays };
}

const selectionInput = z.object({
  sizeId: z.string().min(1).max(64),
  optionIds: z.array(z.string().min(1).max(64)).max(100),
});

/**
 * The official base price of a custom cake for this bakery. Options are looked up only within the
 * bakery's own configuration, so ids from another bakery are rejected as unknown.
 */
export async function quoteCustomCake(
  bakeryId: string,
  selection: unknown,
): Promise<Result<Quote, QuoteError | "INVALID_INPUT">> {
  const parsed = selectionInput.safeParse(selection);
  if (!parsed.success) return err("INVALID_INPUT");
  return computeQuote(await getPricingConfig(bakeryId), parsed.data);
}
