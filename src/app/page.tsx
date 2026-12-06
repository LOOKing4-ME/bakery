import type { EventType } from "@prisma/client";
import Image from "next/image";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClass } from "@/components/ui/styles";
import { imageUrl } from "@/lib/images/store";
import { getCurrentUser } from "@/modules/identity";
import { ratingAverages } from "@/modules/reviews";
import { type BakeryCard, DISTRICTS, EVENT_TYPES, discoveryHref, listBakeries, listFeatured, parseDiscovery } from "@/modules/storefront";
import { CardPhotos } from "./card-photos";
import { FadeOnScroll } from "./fade-on-scroll";
import { type FeaturedCard, FeaturedCarousel } from "./featured-carousel";
import { HomeHeader, type Shortcut } from "./home-header";
import { NotificationBell } from "./notification-bell";

type FilterLink = { label: string; href: string; active: boolean };

type Props = { searchParams: Promise<Record<"q" | "district" | "event" | "delivery" | "custom" | "page", string | string[] | undefined>> };

const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

/** The home page (SPEC-design-v2.md): search and filters on top, then every open bakery. */
export default async function Home({ searchParams }: Props) {
  const filter = parseDiscovery(await searchParams);
  const filtered = Boolean(filter.q || filter.delivery || filter.custom || filter.districts.length || filter.eventTypes.length);
  // The admin's picks show only on the plain first page: a search or filter is about finding, not browsing.
  const showFeatured = !filtered && filter.page === 1;
  const [user, result, featured] = await Promise.all([getCurrentUser(), listBakeries(filter), showFeatured ? listFeatured() : Promise.resolve([])]);
  const ratings = await ratingAverages([...result.items, ...featured].map((b) => b.id));
  // Changing a filter starts again from the first page.
  const base = { ...filter, page: 1 };
  const keep = [...new URL(discoveryHref(base), "http://x").searchParams].filter(([name]) => name !== "q");

  // "Түргэн хайлт" in the search panel (canvas): each one turns its filter on.
  const shortcuts: Shortcut[] = [
    { label: "Хүргэлттэй бэйкери", hint: "шүүлтүүр", href: discoveryHref({ ...base, delivery: true }) },
    { label: "Захиалгат торт хийдэг", hint: "шүүлтүүр", href: discoveryHref({ ...base, custom: true }) },
    { label: "Хүргэлттэй, захиалгат торт хийдэг", hint: "хоёулаа", href: discoveryHref({ ...base, delivery: true, custom: true }) },
  ];
  const quick: FilterLink[] = [
    { label: "Хүргэлттэй", href: discoveryHref({ ...base, delivery: !filter.delivery }), active: filter.delivery },
    { label: "Захиалгат торт хийдэг", href: discoveryHref({ ...base, custom: !filter.custom }), active: filter.custom },
  ];
  const events: FilterLink[] = (Object.entries(EVENT_TYPES) as [EventType, string][]).map(([code, label]) => ({
    label,
    href: discoveryHref({ ...base, eventTypes: toggle(filter.eventTypes, code) }),
    active: filter.eventTypes.includes(code),
  }));
  const chosen = [
    ...(filter.q ? [{ label: `«${filter.q}»`, href: discoveryHref({ ...base, q: "" }) }] : []),
    ...quick.filter((f) => f.active),
    ...events.filter((f) => f.active),
    // Old links may still carry districts; they show and can be removed like the rest.
    ...filter.districts.map((d) => ({ label: DISTRICTS[d], href: discoveryHref({ ...base, districts: filter.districts.filter((x) => x !== d) }) })),
  ];

  return (
    <main className="mx-auto flex max-w-md flex-col gap-7 pb-6">
      <h1 className="sr-only">Бэйкерийн захиалга</h1>
      <HomeHeader bell={<NotificationBell />} q={filter.q} keep={keep} shortcuts={shortcuts} chosen={chosen} />

      {/* Not in the design: kept for screen readers and the keyboard (it shows when a link in it has the focus). */}
      <p className="sr-only px-6 text-[15px] text-muted focus-within:not-sr-only">
        {user ? (
          <>
            Сайн байна уу,{" "}
            <span data-testid="current-user" className="font-bold text-ink">
              {user.name}
            </span>
          </>
        ) : (
          <>
            <Link href="/login" className="font-bold text-brand underline-offset-4 hover:underline">
              Нэвтрэх
            </Link>{" "}
            эсвэл{" "}
            <Link href="/register" className="font-bold text-brand underline-offset-4 hover:underline">
              Бүртгүүлэх
            </Link>
          </>
        )}
      </p>

      {featured.length > 0 && (
        <FadeOnScroll data-testid="featured">
          <section aria-labelledby="featured-title" className="px-6">
            <FeaturedCarousel title="Санал болгож буй" titleId="featured-title" cards={featured.map((b) => toFeatured(b, ratings.get(b.id)))} />
          </section>
        </FadeOnScroll>
      )}

      <section aria-labelledby="list-title" className="px-6">
        <div className="mb-2 flex items-baseline justify-between">
          <h2 id="list-title" className="text-[13px] font-bold uppercase tracking-wider text-muted">
            {filtered ? "Хайлтын үр дүн" : "Бүх бэйкери"}
          </h2>
          <span className="text-[13px] font-semibold text-muted" data-testid="result-count" role="status">
            {result.total} бэйкери
          </span>
        </div>

        {result.items.length === 0 ? (
          <div className="mt-3">
            <EmptyState>
              <p>{filtered ? "Таарах бэйкери олдсонгүй. Шүүлтүүрээ цөөлж үзээрэй." : "Тогоочид удахгүй энд дэлгүүрээ нээнэ."}</p>
              {filtered && (
                <Link href="/" className={buttonClass("soft", "mt-4")}>
                  Цэвэрлэх
                </Link>
              )}
            </EmptyState>
          </div>
        ) : (
          <ul>
            {result.items.map((b) => (
              <li key={b.id} className="border-b border-line last:border-b-0">
                <Row bakery={b} rating={ratings.get(b.id)} />
              </li>
            ))}
          </ul>
        )}

        {result.pageCount > 1 && (
          <nav aria-label="Хуудаслалт" className="mt-6 flex items-center justify-center gap-4 text-sm font-bold">
            {result.page > 1 && (
              <Link href={discoveryHref({ ...filter, page: result.page - 1 })} className={buttonClass("soft")}>
                ← Өмнөх
              </Link>
            )}
            <span>
              {result.page} / {result.pageCount}
            </span>
            {result.page < result.pageCount && (
              <Link href={discoveryHref({ ...filter, page: result.page + 1 })} className={buttonClass("soft")}>
                Дараах →
              </Link>
            )}
          </nav>
        )}
      </section>
    </main>
  );
}

/** One bakery: its product photos take turns in the square, then name, district and what it offers. No price. */
function Row({ bakery: b, rating }: { bakery: BakeryCard; rating?: number }) {
  // As on the canvas: "Баянзүрх · Хүргэлттэй, Захиалгат".
  const offers = tagsOf(b).join(", ").replace("Захиалгат торт", "Захиалгат");
  const meta = [b.district && DISTRICTS[b.district], offers].filter(Boolean).join(" · ");
  return (
    <Link href={`/b/${b.slug}`} data-testid="bakery-card" data-shares="" className="press flex items-center gap-4 py-3">
      <span data-share="cover" className="relative size-16 shrink-0 overflow-hidden rounded-[1.125rem] bg-tint">
        {b.images.length > 0 ? (
          <CardPhotos urls={b.images.map(imageUrl)} compact />
        ) : b.logoKey ? (
          <Image src={imageUrl(b.logoKey)} alt="" fill unoptimized className="object-cover" />
        ) : (
          <span aria-hidden className="flex size-full items-center justify-center text-2xl font-extrabold text-brand">
            {b.name.slice(0, 1)}
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span data-share="name" className="block w-fit max-w-full truncate text-base font-bold">
          {b.name}
        </span>
        <span className="block truncate text-[13px] text-muted">{meta}</span>
      </span>
      {rating !== undefined ? (
        <span className="shrink-0 text-sm font-bold" data-testid="card-rating">
          <span aria-hidden>★ </span>
          <span className="sr-only">Үнэлгээ </span>
          {rating.toFixed(1)}
        </span>
      ) : (
        <span className="shrink-0 text-sm font-bold">Шинэ</span>
      )}
    </Link>
  );
}

function toFeatured(b: BakeryCard, rating?: number): FeaturedCard {
  return {
    slug: b.slug,
    name: b.name,
    place: b.district ? DISTRICTS[b.district] : "",
    badge: rating === undefined ? "Шинэ" : `★ ${rating.toFixed(1)}`,
    tags: tagsOf(b),
    image: b.images[0] ? imageUrl(b.images[0]) : null,
  };
}

/** What a bakery offers, in the canvas's words. */
function tagsOf(b: BakeryCard): string[] {
  return [b.delivers ? "Хүргэлттэй" : "Ирж авна", ...(b.custom ? ["Захиалгат торт"] : [])];
}
