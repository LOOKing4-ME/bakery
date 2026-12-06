import type { StorefrontProfile } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { type UploadError, processUpload } from "@/lib/images/process";
import { imageStore } from "@/lib/images/store";
import { type Result, err, ok } from "@/lib/result";
import { DISTRICT_CODES, EVENT_TYPE_CODES } from "./labels";
import { forgetHidden } from "./moderation";

export type StorefrontSettings = Omit<StorefrontProfile, "bakeryId" | "updatedAt">;

const DEFAULTS: StorefrontSettings = {
  about: "",
  hours: "",
  district: null,
  eventTypes: [],
  logoKey: null,
  coverKey: null,
  minLeadDays: 1,
  depositPercent: 50,
  pickupEnabled: true,
  deliveryEnabled: false,
  deliveryWanted: false,
  customCakes: true,
  deliveryFee: 0,
  deliveryDistricts: [],
};

/** A bakery's storefront settings, with defaults when nothing has been saved yet. */
export async function getStorefrontProfile(bakeryId: string): Promise<StorefrontSettings> {
  const row = await db.storefrontProfile.findUnique({ where: { bakeryId }, omit: { bakeryId: true, updatedAt: true } });
  return row ?? { ...DEFAULTS };
}

const introInput = z.object({
  about: z.string().trim().max(2000),
  hours: z.string().trim().max(200),
  // Empty select value means "not set".
  district: z.union([z.literal(""), z.enum(DISTRICT_CODES as [string, ...string[]])]),
  eventTypes: z.array(z.enum(EVENT_TYPE_CODES as [string, ...string[]])).max(EVENT_TYPE_CODES.length * 2),
});

export async function saveIntro(bakeryId: string, input: unknown): Promise<Result<void, "INVALID_INPUT">> {
  const parsed = introInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  const data = {
    about: parsed.data.about,
    hours: parsed.data.hours,
    district: (parsed.data.district || null) as StorefrontProfile["district"],
    eventTypes: [...new Set(parsed.data.eventTypes)] as StorefrontProfile["eventTypes"],
  };
  await db.storefrontProfile.upsert({ where: { bakeryId }, create: { bakeryId, ...data }, update: data });
  return ok(undefined);
}

export type BrandImage = "logo" | "cover";
const column = { logo: "logoKey", cover: "coverKey" } as const;

/** Processes and stores a logo or cover image, then deletes the one it replaces. */
export async function setBrandImage(
  bakeryId: string,
  kind: BrandImage,
  bytes: Uint8Array,
): Promise<Result<{ key: string }, UploadError>> {
  const processed = await processUpload(bytes);
  if (!processed.ok) return processed;

  const store = imageStore();
  const key = await store.put(processed.value.bytes);
  const previous = (await getStorefrontProfile(bakeryId))[column[kind]];
  try {
    await db.storefrontProfile.upsert({
      where: { bakeryId },
      create: { bakeryId, [column[kind]]: key },
      update: { [column[kind]]: key },
    });
  } catch (e) {
    await store.delete(key); // do not leave an orphan file behind
    throw e;
  }
  if (previous) await Promise.all([store.delete(previous), forgetHidden([previous])]);
  return ok({ key });
}

export async function removeBrandImage(bakeryId: string, kind: BrandImage): Promise<void> {
  const previous = (await getStorefrontProfile(bakeryId))[column[kind]];
  if (!previous) return;
  await db.storefrontProfile.update({ where: { bakeryId }, data: { [column[kind]]: null } });
  await Promise.all([imageStore().delete(previous), forgetHidden([previous])]);
}
