import type { BakeryStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { hiddenKeys } from "./moderation";
import { type StorefrontSettings, getStorefrontProfile } from "./profile";

/**
 * The only Bakery columns storefront may read (Bakery belongs to identity). Register number,
 * bank details and the owner are deliberately absent, so they cannot reach a public page.
 */
export const PUBLIC_BAKERY_SELECT = {
  id: true,
  slug: true,
  name: true,
  phone: true,
  address: true,
  status: true,
} as const;

export type PublicBakery = {
  id: string;
  slug: string;
  name: string;
  phone: string;
  address: string | null;
  status: BakeryStatus;
  storefront: StorefrontSettings;
};

async function load(slug: string): Promise<PublicBakery | null> {
  const bakery = await db.bakery.findUnique({ where: { slug: slug.toLowerCase() }, select: PUBLIC_BAKERY_SELECT });
  if (!bakery) return null;
  const [storefront, hidden] = await Promise.all([getStorefrontProfile(bakery.id), hiddenKeys(bakery.id)]);
  // Images an admin hid are not shown on the public page (nor to the owner previewing it).
  const visible = (key: string | null) => (key && !hidden.has(key) ? key : null);
  return { ...bakery, storefront: { ...storefront, logoKey: visible(storefront.logoKey), coverKey: visible(storefront.coverKey) } };
}

/** A bakery's public page data, only once an admin has approved it. */
export async function getPublicBakery(slug: string): Promise<PublicBakery | null> {
  const bakery = await load(slug);
  return bakery?.status === "approved" ? bakery : null;
}

/**
 * What a given visitor may see at /b/<slug>: everyone sees approved bakeries; the owner also sees
 * their own bakery in any other state, and admins any bakery, marked as a preview.
 */
export async function getBakeryForViewer(
  slug: string,
  viewer: { bakeryId: string | null; isAdmin?: boolean } | null,
): Promise<{ bakery: PublicBakery; preview: "owner" | "admin" | null } | null> {
  const bakery = await load(slug);
  if (!bakery) return null;
  if (bakery.status === "approved") return { bakery, preview: null };
  if (viewer?.bakeryId && viewer.bakeryId === bakery.id) return { bakery, preview: "owner" };
  if (viewer?.isAdmin) return { bakery, preview: "admin" };
  return null;
}
