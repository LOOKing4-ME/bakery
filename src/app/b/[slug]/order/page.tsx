import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { earliestDate } from "@/modules/custom-order";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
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
    <main className="mx-auto max-w-md px-4 pb-8 pt-3">
      <PageHeader title="Custom торт захиалах" back={{ href: `/b/${bakery.slug}`, label: `${bakery.name} руу буцах` }} />
      <p className="mb-5 mt-1 text-[15px] text-muted">
        Хүсэлтээ илгээхэд тогооч таны загварыг харж эцсийн үнийн санал явуулна. Саналыг зөвшөөрсний дараа урьдчилгаа
        ({handover.depositPercent}%) төлнө.
      </p>

      {own ? (
        <EmptyState data-testid="order-unavailable">
          Өөрийн бэйкериэс захиалах боломжгүй.
        </EmptyState>
      ) : pricing.sizes.length === 0 ? (
        <EmptyState data-testid="order-unavailable">
          Энэ бэйкери custom тортын үнэ оруулаагүй байна. Утсаар холбогдоно уу.
        </EmptyState>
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
