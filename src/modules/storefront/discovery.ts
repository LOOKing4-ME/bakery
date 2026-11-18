import type { District, EventType, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { PUBLIC_BAKERY_SELECT } from "./public";

export const PAGE_SIZE = 20;

export type BakeryCard = {
  slug: string;
  name: string;
  district: District | null;
  eventTypes: EventType[];
  logoKey: string | null;
  minBasePrice: number | null;
};

export type DiscoveryFilter = { district?: District; eventType?: EventType; page?: number };

/**
 * Approved bakeries for the home page, newest first. A district matches bakeries located there
 * or delivering there, since both can serve a customer in that district.
 */
export async function listBakeries(filter: DiscoveryFilter = {}) {
  const page = Math.max(1, Math.floor(filter.page ?? 1));
  const where: Prisma.BakeryWhereInput = {
    status: "approved",
    ...(filter.district || filter.eventType
      ? {
          storefront: {
            ...(filter.eventType ? { eventTypes: { has: filter.eventType } } : {}),
            ...(filter.district
              ? {
                  OR: [
                    { district: filter.district },
                    { deliveryEnabled: true, deliveryDistricts: { has: filter.district } },
                  ],
                }
              : {}),
          },
        }
      : {}),
  };

  const [total, rows] = await Promise.all([
    db.bakery.count({ where }),
    db.bakery.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        slug: PUBLIC_BAKERY_SELECT.slug,
        name: PUBLIC_BAKERY_SELECT.name,
        storefront: { select: { district: true, eventTypes: true, logoKey: true } },
        cakeSizes: { select: { basePrice: true }, orderBy: { basePrice: "asc" }, take: 1 },
        hiddenImages: { select: { imageKey: true } },
      },
    }),
  ]);

  const items: BakeryCard[] = rows.map((b) => ({
    slug: b.slug,
    name: b.name,
    district: b.storefront?.district ?? null,
    eventTypes: b.storefront?.eventTypes ?? [],
    // A logo an admin hid is not shown on the card either.
    logoKey:
      b.storefront?.logoKey && !b.hiddenImages.some((h) => h.imageKey === b.storefront?.logoKey) ? b.storefront.logoKey : null,
    minBasePrice: b.cakeSizes[0]?.basePrice ?? null,
  }));
  return { items, total, page, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}
