import type { District } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { type Result, err, ok } from "@/lib/result";
import { DISTRICT_CODES } from "./labels";
import { getStorefrontProfile } from "./profile";

export type Fulfillment = {
  pickup: { enabled: boolean; address: string | null };
  delivery: { enabled: boolean; fee: number; districts: District[] };
  /** Share of the order total paid up front (50–100). */
  depositPercent: number;
};

export type FulfillmentError = "INVALID_INPUT" | "INVALID_DEPOSIT" | "NONE_ENABLED" | "NO_DISTRICTS";

/** How a bakery hands over orders. The pickup address is the one in the bakery profile. */
export async function getFulfillment(bakeryId: string): Promise<Fulfillment> {
  const [profile, bakery] = await Promise.all([
    getStorefrontProfile(bakeryId),
    db.bakery.findUnique({ where: { id: bakeryId }, select: { address: true } }),
  ]);
  return {
    pickup: { enabled: profile.pickupEnabled, address: bakery?.address ?? null },
    delivery: {
      enabled: profile.deliveryEnabled,
      fee: profile.deliveryFee,
      // Keep the platform's district order, whatever order they were saved in.
      districts: DISTRICT_CODES.filter((d) => profile.deliveryDistricts.includes(d)),
    },
    depositPercent: profile.depositPercent,
  };
}

const fulfillmentInput = z.object({
  pickupEnabled: z.boolean(),
  deliveryEnabled: z.boolean(),
  deliveryFee: z.coerce.number().int().min(0).max(1_000_000),
  deliveryDistricts: z.array(z.enum(DISTRICT_CODES as [District, ...District[]])).max(DISTRICT_CODES.length * 2),
});

export const DEPOSIT_PERCENT = { min: 50, max: 100 } as const;
const depositInput = z.coerce.number().int().min(DEPOSIT_PERCENT.min).max(DEPOSIT_PERCENT.max);

/** At least one way must be on; delivery needs at least one district. */
export async function saveFulfillment(bakeryId: string, input: unknown): Promise<Result<void, FulfillmentError>> {
  const parsed = fulfillmentInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  // Optional: a form without the field keeps the saved share.
  const rawDeposit = (input as { depositPercent?: unknown } | null)?.depositPercent;
  const deposit = rawDeposit === undefined ? undefined : depositInput.safeParse(rawDeposit);
  if (deposit && !deposit.success) return err("INVALID_DEPOSIT");
  const d = parsed.data;
  if (!d.pickupEnabled && !d.deliveryEnabled) return err("NONE_ENABLED");
  const districts = [...new Set(d.deliveryDistricts)];
  if (d.deliveryEnabled && districts.length === 0) return err("NO_DISTRICTS");

  const data = {
    pickupEnabled: d.pickupEnabled,
    deliveryEnabled: d.deliveryEnabled,
    // The answer given when opening the bakery is now replaced by the actual settings.
    deliveryWanted: d.deliveryEnabled,
    deliveryFee: d.deliveryFee,
    deliveryDistricts: districts,
    ...(deposit ? { depositPercent: deposit.data } : {}),
  };
  await db.storefrontProfile.upsert({ where: { bakeryId }, create: { bakeryId, ...data }, update: data });
  return ok(undefined);
}
