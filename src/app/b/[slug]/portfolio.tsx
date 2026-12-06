import type { EventType, PortfolioItem } from "@prisma/client";
import Image from "next/image";
import Link from "next/link";
import { cardClass, chipClass } from "@/components/ui/styles";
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
  return (
    <section aria-labelledby="portfolio-title" className="mt-7">
      <h2 id="portfolio-title" className="scroll-mt-20 text-xl font-extrabold">
        Өмнөх ажлууд
      </h2>

      {eventTypes.length > 1 && (
        <nav aria-label="Арга хэмжээгээр шүүх" className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
          <Link href={`/b/${slug}#portfolio-title`} scroll={false} className={chipClass(!active)} aria-current={!active ? "true" : undefined}>
            Бүгд
          </Link>
          {eventTypes.map((e) => (
            <Link
              key={e}
              href={`/b/${slug}?event=${e}#portfolio-title`}
              scroll={false}
              className={chipClass(active === e)}
              aria-current={active === e ? "true" : undefined}
            >
              {EVENT_TYPES[e]}
            </Link>
          ))}
        </nav>
      )}

      <ul className="mt-3 grid grid-cols-2 gap-3.5">
        {items.map((p) => (
          <li key={p.id} data-testid="portfolio-card" className={`overflow-hidden ${cardClass}`}>
            <div className="relative aspect-square">
              <Image src={imageUrl(p.imageKey)} alt={p.caption || EVENT_TYPES[p.eventType]} fill unoptimized className="object-cover" />
            </div>
            <div className="space-y-0.5 p-3 text-sm">
              <p className="font-bold text-brand">{EVENT_TYPES[p.eventType]}</p>
              {p.caption && <p className="[overflow-wrap:anywhere]">{p.caption}</p>}
              {(p.sizeLabel || p.approxPrice !== null) && (
                <p className="text-muted">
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
