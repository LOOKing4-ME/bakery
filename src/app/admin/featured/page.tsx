import type { Metadata } from "next";
import { imageUrl } from "@/lib/images/store";
import { requireRole } from "@/modules/identity";
import { DISTRICTS, MAX_FEATURED, type FeaturedRow, featurableBakeries, featuredForAdmin } from "@/modules/storefront";
import { FeaturedBoard, type BoardRow } from "./featured-board";

export const metadata: Metadata = { title: "Санал болгож буй" };

type Props = { searchParams: Promise<{ q?: string }> };

const GAP = { NOT_PUBLIC: "Нээлттэй биш тул нүүрэнд харагдахгүй", NO_PHOTO: "Зураггүй тул нүүрэнд харагдахгүй" } as const;

function row(r: FeaturedRow): BoardRow {
  const photos = r.images.length;
  return {
    id: r.id,
    name: r.name,
    place: [r.district && DISTRICTS[r.district], photos ? `${photos} зураг` : null].filter(Boolean).join(" · "),
    image: r.images[0] ? imageUrl(r.images[0]) : null,
    gap: r.gap ? GAP[r.gap] : null,
  };
}

/** The home page's "Санал болгож буй" (SPEC-design-v2.md): an admin picks up to 8 bakeries and their order. */
export default async function FeaturedPage({ searchParams }: Props) {
  await requireRole("admin");
  const q = ((await searchParams).q ?? "").trim().slice(0, 80);
  const [picked, found] = await Promise.all([featuredForAdmin(), featurableBakeries(q)]);
  return <FeaturedBoard picked={picked.map(row)} found={found.map(row)} q={q} max={MAX_FEATURED} />;
}
