import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { earliestDate } from "@/modules/custom-order";
import { getCurrentUser } from "@/modules/identity";
import { DISTRICTS, getFulfillment, getPricingConfig, getPublicBakery } from "@/modules/storefront";
import { OrderForm } from "./order-form";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ size?: string | string[]; opt?: string | string[] }> };

export const metadata: Metadata = { title: "Захиалга" };

const list = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);
const ymd = (d: Date) => d.toISOString().slice(0, 10);

export default async function OrderPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const query = await searchParams;
  const bakery = await getPublicBakery(slug);
  if (!bakery) notFound();

  const user = await getCurrentUser();
  if (!user) {
    const back = new URLSearchParams();
    for (const s of list(query.size).slice(0, 1)) back.set("size", s);
    for (const o of list(query.opt)) back.append("opt", o);
    const path = `/b/${bakery.slug}/order${back.size ? `?${back}` : ""}`;
    redirect(`/login?next=${encodeURIComponent(path)}`);
  }

  const [pricing, handover] = await Promise.all([getPricingConfig(bakery.id), getFulfillment(bakery.id)]);
  const own = user.bakeryId === bakery.id;
  const now = new Date();
  const earliest = ymd(earliestDate(now, pricing.minLeadDays));
  const latest = ymd(new Date(earliestDate(now, 0).getTime() + 365 * 86_400_000));

  return (
    <main className="mx-auto max-w-2xl px-4 pb-16 pt-6">
      <Link href={`/b/${bakery.slug}`} className="text-sm text-stone-500 hover:text-stone-800">
        ← {bakery.name}
      </Link>
      <h1 className="mt-3 text-2xl font-semibold">Custom торт захиалах</h1>
      <p className="mt-1 text-sm text-stone-600">
        Хүсэлтээ илгээхэд тогооч таны загварыг харж эцсийн үнийн санал явуулна. Саналыг зөвшөөрсний дараа урьдчилгаа
        ({handover.depositPercent}%) төлнө.
      </p>

      {own ? (
        <p data-testid="order-unavailable" className="mt-6 rounded-lg bg-stone-100 p-4 text-sm text-stone-700">
          Өөрийн бэйкериэс захиалах боломжгүй.
        </p>
      ) : pricing.sizes.length === 0 ? (
        <p data-testid="order-unavailable" className="mt-6 rounded-lg bg-stone-100 p-4 text-sm text-stone-700">
          Энэ бэйкери custom тортын үнэ оруулаагүй байна. Утсаар холбогдоно уу.
        </p>
      ) : (
        <OrderForm
          slug={bakery.slug}
          pricing={pricing}
          initial={{ sizeId: list(query.size)[0], optionIds: list(query.opt) }}
          earliest={earliest}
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
