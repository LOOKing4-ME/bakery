import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatMnt } from "@/lib/money";
import { EVENT_LABEL, loadOrderFor } from "@/modules/custom-order";
import { requireUser } from "@/modules/identity";
import { DISTRICTS, EVENT_TYPES } from "@/modules/storefront";
import { StatusBadge } from "../status-badge";

type Props = { params: Promise<{ code: string }> };

export const metadata: Metadata = { title: "Захиалга" };

type Estimate = { sizeName?: string; base?: number; lines?: { group: string; label: string; amount: number }[]; total?: number };

const ymd = (d: Date) => d.toISOString().slice(0, 10);
const when = (d: Date) =>
  new Intl.DateTimeFormat("mn-MN", { timeZone: "Asia/Ulaanbaatar", dateStyle: "short", timeStyle: "short" }).format(d);

export default async function OrderDetailPage({ params }: Props) {
  const user = await requireUser();
  const loaded = await loadOrderFor(user, (await params).code);
  // Strangers and missing codes look the same. The тогооч's own view of an order lives under /dashboard (O5).
  if (!loaded || loaded.as !== "customer") notFound();
  const { order } = loaded;
  const estimate = (order.estimate ?? {}) as Estimate;
  const quote = order.currentQuote;

  return (
    <article data-testid="order-detail">
      <Link href="/orders" className="text-sm text-stone-500 hover:text-stone-800">
        ← Миний захиалга
      </Link>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="font-mono text-2xl font-semibold" data-testid="order-code">
          {order.code}
        </h1>
        <StatusBadge status={order.status} />
      </div>
      <p className="mt-1 text-stone-600">
        <Link href={`/b/${order.bakery.slug}`} className="font-medium text-amber-800 hover:underline">
          {order.bakery.name}
        </Link>{" "}
        · {order.kind === "custom" ? "Custom торт" : "Бэлэн бүтээгдэхүүн"}
      </p>
      {order.closedReason && (
        <p className="mt-3 rounded-lg bg-stone-100 p-3 text-sm text-stone-700" data-testid="closed-reason">
          {order.closedReason}
        </p>
      )}

      {quote && (
        <section className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-4" data-testid="current-quote">
          <h2 className="font-semibold">Тогоочийн үнийн санал</h2>
          <dl className="mt-2 space-y-1 text-sm">
            <Row label="Торт">{formatMnt(quote.cakePrice)}</Row>
            {quote.deliveryFee > 0 && <Row label="Хүргэлт">{formatMnt(quote.deliveryFee)}</Row>}
            <Row label="Нийт" strong>
              <span data-testid="quote-total">{formatMnt(quote.total)}</span>
            </Row>
            <Row label={`Урьдчилгаа (${quote.depositPercent}%)`}>
              <span data-testid="quote-deposit">{formatMnt(quote.deposit)}</span>
            </Row>
            <Row label="Үлдэгдэл (хүлээн авахдаа)">{formatMnt(quote.total - quote.deposit)}</Row>
          </dl>
          {quote.note && <p className="mt-2 whitespace-pre-line text-sm text-stone-700">{quote.note}</p>}
        </section>
      )}

      <section className="mt-6 space-y-1 rounded-lg border border-stone-200 bg-white p-4 text-sm">
        <h2 className="mb-2 font-semibold">Дэлгэрэнгүй</h2>
        <dl className="space-y-1">
          <Row label="Огноо">{ymd(order.eventDate)}</Row>
          {order.eventType && <Row label="Төрөл">{EVENT_TYPES[order.eventType]}</Row>}
          {order.fulfillment === "pickup" ? (
            <Row label="Очиж авах">{order.bakery.address ?? "Хаягийг тогоочоос тодруулна уу"}</Row>
          ) : (
            <>
              <Row label="Хүргүүлэх">
                {order.district ? DISTRICTS[order.district] : ""}, {order.address}
              </Row>
              <Row label="Хүргэлтийн төлбөр">{order.deliveryFee > 0 ? formatMnt(order.deliveryFee) : "Үнэгүй"}</Row>
            </>
          )}
        </dl>
      </section>

      {order.kind === "custom" && estimate.sizeName && (
        <section className="mt-4 rounded-lg border border-stone-200 bg-white p-4 text-sm" data-testid="estimate">
          <h2 className="mb-2 font-semibold">Таны сонголт (тооцоолуур)</h2>
          <dl className="space-y-1">
            <Row label={estimate.sizeName}>{formatMnt(estimate.base ?? 0)}</Row>
            {(estimate.lines ?? []).map((l, i) => (
              <Row key={i} label={`${l.group}: ${l.label}`}>
                {formatMnt(l.amount, { sign: true })}
              </Row>
            ))}
            <Row label="Тооцоолсон дүн" strong>
              {formatMnt(estimate.total ?? 0)}
            </Row>
          </dl>
          {!quote && <p className="mt-2 text-xs text-stone-500">Эцсийн үнийг тогооч санал болгоно.</p>}
        </section>
      )}

      {order.items.length > 0 && (
        <section className="mt-4 rounded-lg border border-stone-200 bg-white p-4 text-sm">
          <h2 className="mb-2 font-semibold">Бүтээгдэхүүн</h2>
          <dl className="space-y-1">
            {order.items.map((i) => (
              <Row key={i.id} label={`${i.name} × ${i.qty}`}>
                {formatMnt(i.unitPrice * i.qty)}
              </Row>
            ))}
          </dl>
        </section>
      )}

      {(order.note || order.referenceKeys.length > 0) && (
        <section className="mt-4 rounded-lg border border-stone-200 bg-white p-4 text-sm">
          <h2 className="mb-2 font-semibold">Загвар</h2>
          {order.note && <p className="whitespace-pre-line text-stone-700">{order.note}</p>}
          {order.referenceKeys.length > 0 && (
            <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5" data-testid="reference-images">
              {order.referenceKeys.map((key) => (
                <li key={key}>
                  {/* Plain <img>: the image optimizer would fetch without the viewer's cookie and cache publicly. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/orders/media/${key}`} alt="Загварын зураг" className="aspect-square w-full rounded-lg object-cover" />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="mt-6">
        <h2 className="font-semibold">Түүх</h2>
        <ol className="mt-2 space-y-2 border-l-2 border-stone-200 pl-4 text-sm" data-testid="order-history">
          {order.events.map((e) => (
            <li key={e.id}>
              <span className="font-medium">{EVENT_LABEL[e.to]}</span>
              <span className="ml-2 text-stone-500">{when(e.at)}</span>
              {e.reason && <span className="block text-stone-600">{e.reason}</span>}
            </li>
          ))}
        </ol>
      </section>
    </article>
  );
}

function Row({ label, strong, children }: { label: string; strong?: boolean; children: React.ReactNode }) {
  return (
    <div className={`flex justify-between gap-4 ${strong ? "border-t border-stone-200 pt-1 font-semibold" : ""}`}>
      <dt className="text-stone-600">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}
