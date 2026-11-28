import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatMnt } from "@/lib/money";
import { getCurrentUser } from "@/modules/identity";
import type { EventType } from "@prisma/client";
import {
  DISTRICTS,
  DISTRICT_CODES,
  EVENT_TYPES,
  getBakeryForViewer,
  getPricingConfig,
  getPublicBakery,
  listPortfolio,
  listProducts,
  portfolioEventTypes,
} from "@/modules/storefront";
import { cardClass } from "@/components/ui/styles";
import { cakeReady } from "@/modules/cake-builder";
import { Calculator } from "./calculator";
import { Portfolio } from "./portfolio";
import { Products } from "./products";
import { RatingSummary } from "./reviews";
import { listPublicReviews, ratingSummary } from "@/modules/reviews";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ event?: string; reviews?: string }> };

/** +97688001122 → 8800 1122 */
const localPhone = (e164: string) => e164.replace(/^\+976(\d{4})(\d{4})$/, "$1 $2");

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const bakery = await getPublicBakery((await params).slug);
  if (!bakery) return { title: "Олдсонгүй" };
  return { title: bakery.name, description: bakery.storefront.about.slice(0, 160) || undefined };
}

export default async function BakeryPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const viewer = await getCurrentUser();
  const found = await getBakeryForViewer(
    slug,
    viewer && { bakeryId: viewer.bakeryId, isAdmin: viewer.roles.includes("admin") },
  );
  if (!found) notFound();
  const { bakery, preview } = found;
  const sf = bakery.storefront;
  const { event, reviews: reviewsParam } = await searchParams;
  // "Цааш үзэх" asks for 20 more at a time; the list opens again on that page. Capped so a URL cannot ask for everything.
  const reviewLimit = Math.min(Math.max(20, Number.parseInt(reviewsParam ?? "20", 10) || 20), 200);
  // hasOwn, not `in`: ?event=toString must not reach the query.
  const activeEvent = event && Object.hasOwn(EVENT_TYPES, event) ? (event as EventType) : null;
  const [pricing, canBuild, portfolio, portfolioTypes, products, rating, reviews] = await Promise.all([
    getPricingConfig(bakery.id),
    cakeReady(bakery.id),
    listPortfolio(bakery.id, activeEvent ?? undefined, { visibleOnly: true }),
    portfolioEventTypes(bakery.id),
    listProducts(bakery.id, { availableOnly: true }),
    ratingSummary(bakery.id),
    listPublicReviews(bakery.id, reviewLimit),
  ]);

  const hasProducts = products.length > 0;
  const hasCakes = pricing.sizes.length > 0;
  const place = [sf.district && DISTRICTS[sf.district], sf.deliveryEnabled ? "Хүргэлттэй" : "Ирж авна"].filter(Boolean).join(" · ");

  return (
    <main className="mx-auto max-w-md pb-6">
      {preview === "owner" && (
        <p data-testid="preview-banner" className="bg-warn-soft px-4 py-2 text-center text-sm text-warn">
          Урьдчилан харах: таны дэлгүүр админ батлах хүртэл зөвхөн танд харагдана.{" "}
          <Link href="/dashboard" className="font-bold underline">
            Самбар
          </Link>
        </p>
      )}
      {preview === "admin" && (
        <p data-testid="preview-banner" className="bg-brand-deep px-4 py-2 text-center text-sm text-on-brand">
          Админ харж байна: энэ дэлгүүр одоогоор нийтэд нээлттэй биш.{" "}
          <Link href={`/admin/bakeries/${slug}`} className="font-bold underline">
            Админ хуудас
          </Link>
        </p>
      )}

      <div className="px-6 pt-6">
        <div className="flex items-center justify-between">
          <Link href="/" data-back="" aria-label="Нүүр хуудас руу буцах" className="flex size-11 items-center justify-center rounded-full border border-line bg-field">
            <svg aria-hidden viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </Link>
          {/* "Асуух" (ask before ordering) joins here with cart-chat. */}
        </div>

        <h1 data-share-target="name" className="mt-7 w-fit text-[30px] font-extrabold leading-tight tracking-tight [overflow-wrap:anywhere]" data-testid="bakery-title">
          {bakery.name}
        </h1>
        {rating ? (
          <RatingSummary slug={bakery.slug} summary={rating} reviews={reviews.items} more={reviews.more} shown={reviewLimit} open={reviewsParam !== undefined} trail={place} />
        ) : (
          <p className="mt-2.5 text-[15px] text-muted" data-testid="bakery-place">
            {place}
          </p>
        )}

        {sf.about && (
          <section className="mt-2">
            <h2 className="sr-only">Бидний тухай</h2>
            <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink [overflow-wrap:anywhere]" data-testid="bakery-about">
              {sf.about}
            </p>
          </section>
        )}

        {sf.eventTypes.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2" aria-label="Арга хэмжээ">
            {sf.eventTypes.map((e) => (
              <li key={e} className="rounded-full bg-tint px-3 py-1 text-sm font-bold text-ink">
                {EVENT_TYPES[e]}
              </li>
            ))}
          </ul>
        )}

        {canBuild && (
          <Link href={`/b/${bakery.slug}/cake`} data-testid="builder-card" className={`press mt-7 flex items-center gap-4 p-6 ${cardClass}`}>
            <span className="flex-1">
              <span className="block text-[19px] font-extrabold">Өөрийн торт бүтээх</span>
              <span className="mt-1 block text-sm leading-relaxed text-muted">Хэлбэр, амт, өнгө, бичгээ өөрөө сонго</span>
            </span>
            <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand text-on-brand">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </span>
          </Link>
        )}
      </div>

      <div className="px-6">
        {hasProducts && <Products products={products} slug={bakery.slug} />}

        {hasCakes && <Calculator config={pricing} slug={bakery.slug} />}

        {portfolioTypes.length > 0 && (
          <Portfolio slug={bakery.slug} items={portfolio} eventTypes={portfolioTypes} active={activeEvent} />
        )}

        <section aria-labelledby="contact-title" className={`mt-7 p-4 text-[15px] ${cardClass}`}>
          <h2 id="contact-title" className="mb-2 text-lg font-extrabold">
            Холбоо барих
          </h2>
          <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1">
            <dt className="text-muted">Утас</dt>
            <dd>
              <a href={`tel:${bakery.phone}`} className="inline-flex min-h-11 items-center font-extrabold text-brand" data-testid="bakery-phone">
                {localPhone(bakery.phone)}
              </a>
            </dd>
            {sf.hours && (
              <>
                <dt className="text-muted">Ажлын цаг</dt>
                <dd>{sf.hours}</dd>
              </>
            )}
            {sf.pickupEnabled && bakery.address && (
              <>
                <dt className="text-muted">Очиж авах</dt>
                <dd className="[overflow-wrap:anywhere]">{bakery.address}</dd>
              </>
            )}
            <dt className="text-muted">Хүргэлт</dt>
            <dd data-testid="delivery-info">
              {sf.deliveryEnabled
                ? `${sf.deliveryFee > 0 ? formatMnt(sf.deliveryFee) : "Үнэгүй"} · ${DISTRICT_CODES.filter((d) =>
                    sf.deliveryDistricts.includes(d),
                  )
                    .map((d) => DISTRICTS[d])
                    .join(", ")}`
                : "Хүргэлтгүй, зөвхөн очиж авна"}
            </dd>
          </dl>
        </section>
      </div>

    </main>
  );
}
