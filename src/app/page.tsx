import type { EventType } from "@prisma/client";
import Image from "next/image";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClass, chipClass, inputClass } from "@/components/ui/styles";
import { imageUrl } from "@/lib/images/store";
import { getCurrentUser, logoutAction } from "@/modules/identity";
import { ratingAverages } from "@/modules/reviews";
import { type BakeryCard, DISTRICTS, EVENT_TYPES, discoveryHref, listBakeries, parseDiscovery } from "@/modules/storefront";
import { CardPhotos } from "./card-photos";
import { DistrictFilter } from "./district-filter";
import { FadeOnScroll } from "./fade-on-scroll";

type Props = { searchParams: Promise<Record<"q" | "district" | "event" | "delivery" | "page", string | string[] | undefined>> };

const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

export default async function Home({ searchParams }: Props) {
  const filter = parseDiscovery(await searchParams);
  const [user, result] = await Promise.all([getCurrentUser(), listBakeries(filter)]);
  const ratings = await ratingAverages(result.items.map((b) => b.id));
  const filtered = Boolean(filter.q || filter.delivery || filter.districts.length || filter.eventTypes.length);
  // Changing a filter starts again from the first page.
  const base = { ...filter, page: 1 };
  const keepFor = (skip: "q" | "district"): [string, string][] =>
    [...new URL(discoveryHref(base), "http://x").searchParams].filter(([name]) => name !== skip);

  return (
    <main className="mx-auto max-w-md pb-6">
      <FadeOnScroll data-testid="home-top">
        <Awning />
        <div className="px-4 pb-2 pt-3">
          <h1 className="text-[26px] font-extrabold leading-tight">Бэйкерийн захиалга</h1>
          <p className="text-[15px] text-muted">Зууханаас дөнгөж гарсан шинэхэн амт</p>

          {user ? (
            <form action={logoutAction} className="mt-2 flex flex-wrap items-center gap-x-4 text-sm">
              <span data-testid="current-user" className="font-bold">
                {user.name}
              </span>
              <Link href="/orders" className="flex min-h-11 items-center font-bold text-brand">
                Миний захиалга
              </Link>
              <Link href="/dashboard" className="flex min-h-11 items-center font-bold text-brand">
                {user.bakeryId ? "Миний бэйкери" : "Бэйкери нээх"}
              </Link>
              <button type="submit" className="min-h-11 font-bold text-muted">
                Гарах
              </button>
            </form>
          ) : (
            <nav aria-label="Бүртгэл" className="mt-3 flex gap-2">
              <Link href="/login" className={buttonClass("soft", "flex-1")}>
                Нэвтрэх
              </Link>
              <Link href="/register" className={buttonClass("primary", "flex-1")}>
                Бүртгүүлэх
              </Link>
            </nav>
          )}

          <form method="get" action="/" role="search" className="mt-3 flex items-center gap-2 rounded-full bg-field pl-4">
            {keepFor("q").map(([name, value], i) => (
              <input key={i} type="hidden" name={name} value={value} />
            ))}
            <svg aria-hidden viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="shrink-0 text-muted">
              <path d="M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14M16.5 16.5 21 21" />
            </svg>
            <input
              type="search"
              name="q"
              defaultValue={filter.q}
              maxLength={80}
              aria-label="Бэйкери хайх"
              placeholder="Бэйкери хайх"
              className="min-h-12 min-w-0 flex-1 rounded-full bg-transparent pr-4 text-base"
            />
          </form>
        </div>
      </FadeOnScroll>

      {/* Links, so every filter works without JavaScript and can be shared. */}
      <nav aria-label="Шүүлтүүр" className="sticky top-0 z-20 flex gap-2 overflow-x-auto bg-page px-4 py-3 [scrollbar-width:none]">
        <FilterLink href="/" active={!filtered}>
          Бүгд
        </FilterLink>
        <FilterLink href={discoveryHref({ ...base, delivery: !filter.delivery })} active={filter.delivery}>
          Хүргэлттэй
        </FilterLink>
        <DistrictFilter
          options={Object.entries(DISTRICTS).map(([code, label]) => ({ code, label }))}
          selected={filter.districts}
          keep={keepFor("district")}
        />
        {(Object.entries(EVENT_TYPES) as [EventType, string][]).map(([code, label]) => (
          <FilterLink key={code} href={discoveryHref({ ...base, eventTypes: toggle(filter.eventTypes, code) })} active={filter.eventTypes.includes(code)}>
            {label}
          </FilterLink>
        ))}
      </nav>

      {/* The district sheet needs JavaScript; this is the plain form instead. */}
      <noscript>
        <form method="get" action="/" aria-label="Дүүрэг" className="flex gap-2 px-4 pb-3">
          {keepFor("district").map(([name, value], i) => (
            <input key={i} type="hidden" name={name} value={value} />
          ))}
          <select name="district" aria-label="Дүүрэг" defaultValue={filter.districts[0] ?? ""} className={inputClass}>
            <option value="">Бүх дүүрэг</option>
            {Object.entries(DISTRICTS).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
          <button type="submit" className={buttonClass()}>
            Шүүх
          </button>
        </form>
      </noscript>

      <div className="px-4">
        <p className="text-sm text-muted" data-testid="result-count" role="status">
          {result.total} бэйкери
        </p>

        {result.items.length === 0 ? (
          <div className="mt-3">
            <EmptyState>
              <p>{filtered ? "Энэ шүүлтүүрт тохирох бэйкери одоогоор алга." : "Тогоочид удахгүй энд дэлгүүрээ нээнэ."}</p>
              {filtered && (
                <Link href="/" className={buttonClass("soft", "mt-4")}>
                  Цэвэрлэх
                </Link>
              )}
            </EmptyState>
          </div>
        ) : (
          <ul className="mt-2 grid gap-[18px]">
            {result.items.map((b) => (
              <li key={b.id}>
                <Card bakery={b} rating={ratings.get(b.id)} />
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
      </div>
    </main>
  );
}

function FilterLink({ href, active, children }: { href: string; active: boolean; children: string }) {
  return (
    <Link href={href} scroll={false} aria-current={active ? "true" : undefined} className={chipClass(active)}>
      {children}
    </Link>
  );
}

function Awning() {
  return (
    <div aria-hidden className="h-[76px] border-t-[10px] border-brand-deep">
      <div className="flex h-full">
        {Array.from({ length: 9 }, (_, i) => (
          <span key={i} className={`flex-1 rounded-b-full ${i % 2 ? "bg-caramel" : "bg-brand"}`} />
        ))}
      </div>
    </div>
  );
}

function Card({ bakery: b, rating }: { bakery: BakeryCard; rating?: number }) {
  const place = [b.district && DISTRICTS[b.district], b.delivers && "Хүргэлттэй"].filter(Boolean).join(" · ");
  return (
    <Link href={`/b/${b.slug}`} data-testid="bakery-card" className="block overflow-hidden rounded-[1.625rem] bg-surface shadow-card">
      <div className="relative h-[218px] bg-tint">
        {b.images.length > 0 ? (
          <CardPhotos urls={b.images.map(imageUrl)} />
        ) : b.logoKey ? (
          <Image src={imageUrl(b.logoKey)} alt="" fill unoptimized className="object-cover" />
        ) : (
          <span aria-hidden className="flex size-full items-center justify-center text-7xl font-extrabold text-brand">
            {b.name.slice(0, 1)}
          </span>
        )}
        {/* Scalloped edge, like piped cream. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 -bottom-px h-3.5 bg-[radial-gradient(circle_at_9px_14px,var(--color-surface)_10px,transparent_10.5px)] bg-[length:18px_14px] bg-repeat-x"
        />
      </div>
      <div className="flex items-center gap-3 px-4 pb-4 pt-3.5">
        <span className="relative flex size-[46px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand text-xl font-extrabold text-white">
          {b.logoKey ? <Image src={imageUrl(b.logoKey)} alt="" fill unoptimized className="object-cover" /> : <span aria-hidden>{b.name.slice(0, 1)}</span>}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-extrabold leading-snug [overflow-wrap:anywhere]">{b.name}</span>
          {place && <span className="block text-sm text-muted">{place}</span>}
        </span>
        {rating !== undefined && (
          <span className="flex shrink-0 items-center gap-1 font-extrabold" data-testid="card-rating">
            <svg aria-hidden viewBox="0 0 24 24" width="18" height="18" className="fill-caramel">
              <path d="m12 3 2.8 5.8 6.2.9-4.5 4.4 1.1 6.3L12 17.4l-5.6 3 1.1-6.3L3 9.7l6.2-.9z" />
            </svg>
            <span className="sr-only">Үнэлгээ </span>
            {rating.toFixed(1)}
          </span>
        )}
      </div>
    </Link>
  );
}
