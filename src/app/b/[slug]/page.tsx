import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { imageUrl } from "@/lib/images/store";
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
import { buttonClass, cardClass } from "@/components/ui/styles";
import { FadeOnScroll } from "@/app/fade-on-scroll";
import { Calculator } from "./calculator";
import { Portfolio } from "./portfolio";
import { PRODUCTS_FORM_ID, Products } from "./products";
import { TopBar } from "./top-bar";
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
  const [pricing, portfolio, portfolioTypes, products, rating, reviews] = await Promise.all([
    getPricingConfig(bakery.id),
    listPortfolio(bakery.id, activeEvent ?? undefined, { visibleOnly: true }),
    portfolioEventTypes(bakery.id),
    listProducts(bakery.id, { availableOnly: true }),
    ratingSummary(bakery.id),
    listPublicReviews(bakery.id, reviewLimit),
  ]);

  const hasProducts = products.length > 0;
  const hasCakes = pricing.sizes.length > 0;

  return (
    <main className={`mx-auto max-w-md ${hasProducts || hasCakes ? "pb-24" : "pb-6"}`}>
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

      <TopBar name={bakery.name} />

      <FadeOnScroll data-testid="bakery-intro">
        <div data-share-target="cover" className="relative h-[280px] bg-linear-to-br from-brand to-tint">
          {sf.coverKey && <Image src={imageUrl(sf.coverKey)} alt="" fill priority unoptimized className="object-cover" />}
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-44 bg-linear-to-b from-page/0 to-page to-90%" />
        </div>

        <div className="relative -mt-16 px-4">
          <div className="flex items-center gap-3">
            <span data-share-target="logo" className="relative flex size-[70px] shrink-0 items-center justify-center overflow-hidden rounded-full border-[3px] border-surface bg-brand text-3xl font-extrabold text-on-brand">
              {sf.logoKey ? (
                <Image src={imageUrl(sf.logoKey)} alt={`${bakery.name} лого`} fill unoptimized className="object-cover" />
              ) : (
                <span aria-hidden>{bakery.name.slice(0, 1)}</span>
              )}
            </span>
            <div className="min-w-0">
              <h1 data-share-target="name" className="w-fit text-2xl font-extrabold leading-tight [overflow-wrap:anywhere]" data-testid="bakery-title">
                {bakery.name}
              </h1>
              <p className="text-sm text-muted">{[sf.district && DISTRICTS[sf.district], sf.deliveryEnabled && "Хүргэлттэй"].filter(Boolean).join(" · ")}</p>
            </div>
          </div>

          {rating && (
            <RatingSummary slug={bakery.slug} summary={rating} reviews={reviews.items} more={reviews.more} shown={reviewLimit} open={reviewsParam !== undefined} />
          )}

          {sf.about && (
            <section className="mt-3">
              <h2 className="sr-only">Бидний тухай</h2>
              <p className="whitespace-pre-line text-[15px] leading-relaxed [overflow-wrap:anywhere]" data-testid="bakery-about">
                {sf.about}
              </p>
            </section>
          )}

          {sf.eventTypes.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Арга хэмжээ">
              {sf.eventTypes.map((e) => (
                <li key={e} className="rounded-full bg-field px-3 py-1 text-sm font-bold text-muted">
                  {EVENT_TYPES[e]}
                </li>
              ))}
            </ul>
          )}
        </div>
      </FadeOnScroll>

      <div className="px-4">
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

      {(hasProducts || hasCakes) && (
        <div data-testid="order-bar" className="fixed inset-x-0 bottom-nav z-30">
          <div className="mx-auto flex max-w-md gap-2.5 bg-page px-3.5 py-2.5 shadow-bar">
            {hasProducts && (
              <button type="submit" form={PRODUCTS_FORM_ID} className={buttonClass("caramel", "flex-1 text-[15px]")}>
                Бүтээгдэхүүн захиалах
              </button>
            )}
            {hasCakes && (
              <a href="#calc" className={buttonClass("primary", "flex-1 text-[15px]")}>
                Өөрийн торт бүтээх
              </a>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
