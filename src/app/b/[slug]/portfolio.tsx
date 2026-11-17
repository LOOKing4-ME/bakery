import type { EventType, PortfolioItem } from "@prisma/client";
import Image from "next/image";
import Link from "next/link";
import { imageUrl } from "@/lib/images/store";
import { formatMnt } from "@/lib/money";
import { EVENT_TYPES } from "@/modules/storefront";

/** Past work, filterable by event type through ?event= links (works without JavaScript). */
export function Portfolio({
  slug,
  items,
  eventTypes,
  active,
}: {
  slug: string;
  items: PortfolioItem[];
  eventTypes: EventType[];
  active: EventType | null;
}) {
  const chip = (selected: boolean) =>
    `rounded-full border px-3 py-1 text-sm ${
      selected ? "border-amber-700 bg-amber-700 text-white" : "border-stone-300 bg-white hover:bg-stone-100"
    }`;

  return (
    <section aria-labelledby="portfolio-title" className="mt-6">
      <h2 id="portfolio-title" className="font-semibold">
        Өмнөх ажлууд
      </h2>

      {eventTypes.length > 1 && (
        <nav aria-label="Арга хэмжээгээр шүүх" className="mt-3 flex flex-wrap gap-2">
          <Link href={`/b/${slug}#portfolio-title`} scroll={false} className={chip(!active)} aria-current={!active ? "true" : undefined}>
            Бүгд
          </Link>
          {eventTypes.map((e) => (
            <Link
              key={e}
              href={`/b/${slug}?event=${e}#portfolio-title`}
              scroll={false}
              className={chip(active === e)}
              aria-current={active === e ? "true" : undefined}
            >
              {EVENT_TYPES[e]}
            </Link>
          ))}
        </nav>
      )}

      <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {items.map((p) => (
          <li key={p.id} data-testid="portfolio-card" className="overflow-hidden rounded-lg border border-stone-200 bg-white">
            <div className="relative aspect-square">
              <Image src={imageUrl(p.imageKey)} alt={p.caption || EVENT_TYPES[p.eventType]} fill unoptimized className="object-cover" />
            </div>
            <div className="space-y-0.5 p-2 text-xs">
              <p className="font-medium text-amber-900">{EVENT_TYPES[p.eventType]}</p>
              {p.caption && <p className="text-stone-700">{p.caption}</p>}
              {(p.sizeLabel || p.approxPrice !== null) && (
                <p className="text-stone-500">
                  {[p.sizeLabel, p.approxPrice !== null ? `~${formatMnt(p.approxPrice)}` : null].filter(Boolean).join(" · ")}
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
