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
  const [pricing, portfolio, portfolioTypes, products, rating, reviews] = await Promise.all([
    getPricingConfig(bakery.id),
    listPortfolio(bakery.id, activeEvent ?? undefined, { visibleOnly: true }),
    portfolioEventTypes(bakery.id),
    listProducts(bakery.id, { availableOnly: true }),
    ratingSummary(bakery.id),
    listPublicReviews(bakery.id, reviewLimit),
  ]);

  return (
    <main className="mx-auto max-w-3xl pb-16">
      {preview === "owner" && (
        <p data-testid="preview-banner" className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">
          Урьдчилан харах: таны дэлгүүр админ батлах хүртэл зөвхөн танд харагдана.{" "}
          <Link href="/dashboard" className="font-medium underline">
            Самбар
          </Link>
        </p>
      )}
      {preview === "admin" && (
        <p data-testid="preview-banner" className="bg-stone-800 px-4 py-2 text-center text-sm text-white">
          Админ харж байна: энэ дэлгүүр одоогоор нийтэд нээлттэй биш.{" "}
          <Link href={`/admin/bakeries/${slug}`} className="font-medium underline">
            Админ хуудас
          </Link>
        </p>
      )}

      <div className="relative aspect-[3/1] w-full bg-stone-200 sm:rounded-b-xl sm:overflow-hidden">
        {sf.coverKey && <Image src={imageUrl(sf.coverKey)} alt="" fill priority unoptimized className="object-cover" />}
      </div>

      <div className="px-4">
        <div className="-mt-10 flex items-end gap-4">
          <div className="relative size-20 shrink-0 overflow-hidden rounded-full border-4 border-stone-50 bg-amber-100">
            {sf.logoKey ? (
              <Image src={imageUrl(sf.logoKey)} alt={`${bakery.name} лого`} fill unoptimized className="object-cover" />
            ) : (
              <span className="flex size-full items-center justify-center text-2xl font-semibold text-amber-800">
                {bakery.name.slice(0, 1)}
              </span>
            )}
          </div>
        </div>

        <h1 className="mt-3 text-2xl font-semibold" data-testid="bakery-title">
          {bakery.name}
        </h1>
        {rating && (
          <RatingSummary slug={bakery.slug} summary={rating} reviews={reviews.items} more={reviews.more} shown={reviewLimit} open={reviewsParam !== undefined} />
        )}
        {sf.district && <p className="text-sm text-stone-600">{DISTRICTS[sf.district]}</p>}

        {sf.eventTypes.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2" aria-label="Арга хэмжээ">
            {sf.eventTypes.map((e) => (
              <li key={e} className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-900">
                {EVENT_TYPES[e]}
              </li>
            ))}
          </ul>
        )}

        {sf.about && (
          <section className="mt-6">
            <h2 className="sr-only">Бидний тухай</h2>
            <p className="whitespace-pre-line text-stone-700" data-testid="bakery-about">
              {sf.about}
            </p>
          </section>
        )}

        <section className="mt-6 rounded-lg border border-stone-200 bg-white p-4 text-sm">
          <h2 className="mb-2 font-semibold">Холбоо барих</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt className="text-stone-500">Утас</dt>
            <dd>
              <a href={`tel:${bakery.phone}`} className="text-amber-800" data-testid="bakery-phone">
                {localPhone(bakery.phone)}
              </a>
            </dd>
            {sf.hours && (
              <>
                <dt className="text-stone-500">Ажлын цаг</dt>
                <dd>{sf.hours}</dd>
              </>
            )}
            {sf.pickupEnabled && bakery.address && (
              <>
                <dt className="text-stone-500">Очиж авах</dt>
                <dd>{bakery.address}</dd>
              </>
            )}
            <dt className="text-stone-500">Хүргэлт</dt>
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

        {portfolioTypes.length > 0 && (
          <Portfolio slug={bakery.slug} items={portfolio} eventTypes={portfolioTypes} active={activeEvent} />
        )}

        {pricing.sizes.length > 0 && <Calculator config={pricing} slug={bakery.slug} />}

        {products.length > 0 && <Products products={products} slug={bakery.slug} />}
      </div>
    </main>
  );
}
