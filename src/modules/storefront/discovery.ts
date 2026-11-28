import type { District, EventType, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { missingFor } from "@/modules/cake-builder/setup";
import { DISTRICTS, EVENT_TYPES } from "./labels";
import { PUBLIC_BAKERY_SELECT } from "./public";

export const PAGE_SIZE = 20;
/** Product photos a home-page card rotates through. */
export const CARD_IMAGES = 5;
const MAX_QUERY = 80;

export type BakeryCard = {
  id: string;
  slug: string;
  name: string;
  district: District | null;
  logoKey: string | null;
  delivers: boolean;
  /** «Өөрийн торт бүтээх» is open here: takes custom cakes and has the essentials ticked (cake-builder). */
  custom: boolean;
  images: string[];
};

/** custom: bakeries where a customer can build their own cake. */
export type DiscoveryFilter = { q?: string; districts?: District[]; eventTypes?: EventType[]; delivery?: boolean; custom?: boolean; page?: number };

type Param = string | string[] | undefined;
const all = (v: Param) => (v === undefined ? [] : [v].flat());

// hasOwn, not `in`: query values like "toString" must not reach the database query.
const known = <K extends string>(map: Record<K, string>, v: Param) =>
  [...new Set(all(v))].filter((k): k is K => Object.hasOwn(map, k));

/** Reads the home page's query string. Unknown values are ignored; ?district= and ?event= may repeat. */
export function parseDiscovery(params: { q?: Param; district?: Param; event?: Param; delivery?: Param; custom?: Param; page?: Param }): Required<DiscoveryFilter> {
  return {
    q: (all(params.q)[0] ?? "").trim().slice(0, MAX_QUERY),
    districts: known(DISTRICTS, params.district),
    eventTypes: known(EVENT_TYPES, params.event),
    delivery: all(params.delivery)[0] === "1",
    custom: all(params.custom)[0] === "1",
    page: Math.max(1, Number.parseInt(all(params.page)[0] ?? "1", 10) || 1),
  };
}

export function discoveryHref(filter: DiscoveryFilter): string {
  const s = new URLSearchParams();
  if (filter.q) s.set("q", filter.q);
  for (const d of filter.districts ?? []) s.append("district", d);
  for (const e of filter.eventTypes ?? []) s.append("event", e);
  if (filter.delivery) s.set("delivery", "1");
  if (filter.custom) s.set("custom", "1");
  if (filter.page && filter.page > 1) s.set("page", String(filter.page));
  return s.size ? `/?${s}` : "/";
}

/** LIKE wildcards are plain characters in a search box. */
export const escapeLike = (s: string) => s.replace(/[\\%_]/g, "\\$&");

/** Districts whose name contains the search text, so "хан-уул" finds bakeries there (SPEC-design-v2.md). */
export function districtsMatching(text: string): District[] {
  const t = text.trim().toLowerCase();
  if (t.length < 2) return [];
  return (Object.entries(DISTRICTS) as [District, string][]).filter(([, label]) => label.toLowerCase().includes(t)).map(([code]) => code);
}

function whereFor({ q, districts = [], eventTypes = [], delivery, custom }: DiscoveryFilter): Prisma.BakeryWhereInput {
  const text = q?.trim().slice(0, MAX_QUERY);
  const profile: Prisma.StorefrontProfileWhereInput[] = [];
  if (eventTypes.length) profile.push({ eventTypes: { hasSome: eventTypes } });
  if (delivery) {
    profile.push({ deliveryEnabled: true, ...(districts.length ? { deliveryDistricts: { hasSome: districts } } : {}) });
  } else if (districts.length) {
    profile.push({ OR: [{ district: { in: districts } }, { deliveryEnabled: true, deliveryDistricts: { hasSome: districts } }] });
  }
  const inDistrict = text ? districtsMatching(text) : [];
  return {
    status: "approved",
    ...(text
      ? {
          OR: [
            { name: { contains: escapeLike(text), mode: "insensitive" } },
            ...(inDistrict.length ? [{ storefront: { district: { in: inDistrict } } }] : []),
          ],
        }
      : {}),
    ...(custom ? { AND: CAKE_READY } : {}),
    ...(profile.length ? { storefront: { AND: profile } } : {}),
  };
}

// The essentials missingFor asks for (cake-builder/setup.ts).
// shortcut: does not check that a ticked tier fits the biggest size, so such a bakery is listed while its card says no; check in SQL if it shows up.
const CAKE_READY: Prisma.BakeryWhereInput[] = [
  { OR: [{ storefront: null }, { storefront: { customCakes: true } }] },
  { cakeChoices: { some: { active: true, kind: "shape" } } },
  { cakeChoices: { some: { active: true, kind: "size", price: { gt: 0 } } } },
  { cakeChoices: { some: { active: true, kind: "tier" } } },
  { cakeChoices: { some: { active: true, kind: "flavor" } } },
  { cakeChoices: { some: { active: true, kind: "color" } } },
];

/** What a card needs from a bakery row; see toCards. */
export const CARD_SELECT = {
  id: PUBLIC_BAKERY_SELECT.id,
  slug: PUBLIC_BAKERY_SELECT.slug,
  name: PUBLIC_BAKERY_SELECT.name,
  storefront: { select: { district: true, logoKey: true, deliveryEnabled: true, customCakes: true } },
  hiddenImages: { select: { imageKey: true } },
  cakeChoices: { where: { active: true }, select: { kind: true, key: true, name: true, hex: true, price: true, minGrams: true, active: true } },
} satisfies Prisma.BakerySelect;

type CardRow = Prisma.BakeryGetPayload<{ select: typeof CARD_SELECT }>;

/** Cards for these bakeries, in the same order, with one query for all their product photos. */
export async function toCards(rows: CardRow[]): Promise<BakeryCard[]> {
  const products = await db.product.findMany({
    where: { bakeryId: { in: rows.map((b) => b.id) }, available: true, imageKeys: { isEmpty: false } },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { bakeryId: true, imageKeys: true },
  });
  return rows.map((b) => {
    const hidden = new Set(b.hiddenImages.map((h) => h.imageKey));
    const photos = products.filter((p) => p.bakeryId === b.id).map((p) => p.imageKeys.filter((k) => !hidden.has(k)));
    const logo = b.storefront?.logoKey;
    return {
      id: b.id,
      slug: b.slug,
      name: b.name,
      district: b.storefront?.district ?? null,
      logoKey: logo && !hidden.has(logo) ? logo : null,
      delivers: b.storefront?.deliveryEnabled ?? false,
      custom: b.storefront?.customCakes !== false && missingFor(b.cakeChoices).length === 0,
      images: cardImages(photos),
    };
  });
}

/** One photo of each product, then a second of each, and so on, so a card shows variety. */
function cardImages(products: string[][]): string[] {
  return [0, 1, 2, 3].flatMap((i) => products.flatMap((keys) => keys.slice(i, i + 1))).slice(0, CARD_IMAGES);
}

/**
 * Approved bakeries for the home page, newest first. A district matches bakeries located there
 * or delivering there, since both can serve a customer in that district; together with "delivery",
 * only those delivering there. Values of one filter are alternatives; different filters must all match.
 */
export async function listBakeries(filter: DiscoveryFilter = {}) {
  const page = Math.max(1, Math.floor(filter.page ?? 1));
  const where = whereFor(filter);

  const [total, rows] = await Promise.all([
    db.bakery.count({ where }),
    db.bakery.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: CARD_SELECT,
    }),
  ]);
  const items = await toCards(rows);
  return { items, total, page, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export type Suggestion = { slug: string; name: string; district: string | null };

/** Up to four open bakeries for the search box as the visitor types: by name or district. */
export async function suggestBakeries(q: string): Promise<Suggestion[]> {
  const text = q.trim().slice(0, MAX_QUERY);
  if (!text) return [];
  const rows = await db.bakery.findMany({
    where: whereFor({ q: text }),
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: 4,
    select: { slug: true, name: true, storefront: { select: { district: true } } },
  });
  return rows.map((b) => ({ slug: b.slug, name: b.name, district: b.storefront?.district ? DISTRICTS[b.storefront.district] : null }));
}
