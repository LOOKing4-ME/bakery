import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { earliestDate } from "@/modules/custom-order";
import { getCurrentUser } from "@/modules/identity";
import { DISTRICTS, getFulfillment, getPublicBakery, listProducts } from "@/modules/storefront";
import { PRODUCT_ORDER_LIMITS } from "@/modules/custom-order/limits";
import { ProductOrderForm } from "./product-order-form";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata: Metadata = { title: "Бүтээгдэхүүн захиалах" };

const ymd = (d: Date) => d.toISOString().slice(0, 10);

export default async function ProductOrderPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const bakery = await getPublicBakery(slug);
  if (!bakery) notFound();
  const products = await listProducts(bakery.id, { availableOnly: true });

  // Only `qty.<id>` of this bakery's products, 0–20; anything else in the query is dropped.
  const query = await searchParams;
  const initial: Record<string, number> = {};
  for (const p of products) {
    const raw = query[`qty.${p.id}`];
    const n = Number(Array.isArray(raw) ? raw[0] : raw);
    if (Number.isInteger(n) && n > 0 && n <= PRODUCT_ORDER_LIMITS.maxQty) initial[p.id] = n;
  }

  const user = await getCurrentUser();
  if (!user) {
    const back = new URLSearchParams(Object.entries(initial).map(([id, n]) => [`qty.${id}`, String(n)]));
    const path = `/b/${bakery.slug}/order/products${back.size ? `?${back}` : ""}`;
    redirect(`/login?next=${encodeURIComponent(path)}`);
  }

  const handover = await getFulfillment(bakery.id);
  const now = new Date();
  const today = ymd(earliestDate(now, 0));
  const latest = ymd(new Date(earliestDate(now, 0).getTime() + 365 * 86_400_000));

  return (
    <main className="mx-auto max-w-2xl px-4 pb-16 pt-6">
      <Link href={`/b/${bakery.slug}`} className="text-sm text-stone-500 hover:text-stone-800">
        ← {bakery.name}
      </Link>
      <h1 className="mt-3 text-2xl font-semibold">Бэлэн бүтээгдэхүүн захиалах</h1>
      <p className="mt-1 text-sm text-stone-600">
        Тогооч захиалгыг хүлээж авмагц урьдчилгаа ({handover.depositPercent}%) 24 цагийн дотор төлнө.
      </p>

      {user.bakeryId === bakery.id ? (
        <p data-testid="order-unavailable" className="mt-6 rounded-lg bg-stone-100 p-4 text-sm text-stone-700">
          Өөрийн бэйкериэс захиалах боломжгүй.
        </p>
      ) : products.length === 0 ? (
        <p data-testid="order-unavailable" className="mt-6 rounded-lg bg-stone-100 p-4 text-sm text-stone-700">
          Энэ бэйкерид одоогоор захиалах бүтээгдэхүүн алга.
        </p>
      ) : (
        <ProductOrderForm
          slug={bakery.slug}
          products={products.map((p) => ({ id: p.id, name: p.name, price: p.price, leadDays: p.leadDays }))}
          initial={initial}
          today={today}
          latest={latest}
          pickup={handover.pickup.enabled ? { address: handover.pickup.address } : null}
          delivery={
            handover.delivery.enabled
              ? { fee: handover.delivery.fee, districts: handover.delivery.districts.map((d) => ({ code: d, label: DISTRICTS[d] })) }
              : null
          }
        />
      )}
    </main>
  );
}
