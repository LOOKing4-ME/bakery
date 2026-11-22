import { formatMnt } from "@/lib/money";
import { ubMonthDayTime } from "@/lib/ub-time";
import { type OrderDetail, eventLabel, isOpen } from "@/modules/custom-order";
import type { PaymentLine } from "@/modules/payments";
import { DISTRICTS, EVENT_TYPES } from "@/modules/storefront";

// The parts of an order both sides see the same way: the customer page (/orders/<code>) and the
// тогооч page (/dashboard/orders/<code>).

type Estimate = { sizeName?: string; base?: number; lines?: { group: string; label: string; amount: number }[]; total?: number };

const ymd = (d: Date) => d.toISOString().slice(0, 10);
const when = (d: Date) =>
  new Intl.DateTimeFormat("mn-MN", { timeZone: "Asia/Ulaanbaatar", dateStyle: "short", timeStyle: "short" }).format(d);

export function Row({ label, strong, children }: { label: string; strong?: boolean; children: React.ReactNode }) {
  return (
    <div className={`flex justify-between gap-4 ${strong ? "border-t border-stone-200 pt-1 font-semibold" : ""}`}>
      <dt className="text-stone-600">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}

export function QuoteSummary({ quote, title, kind = "custom" }: { quote: NonNullable<OrderDetail["currentQuote"]>; title: string; kind?: OrderDetail["kind"] }) {
  return (
    <section className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-4" data-testid="current-quote">
      <h2 className="font-semibold">{title}</h2>
      <dl className="mt-2 space-y-1 text-sm">
        <Row label={kind === "products" ? "Бүтээгдэхүүн" : "Торт"}>{formatMnt(quote.cakePrice)}</Row>
        {quote.deliveryFee > 0 && <Row label="Хүргэлт">{formatMnt(quote.deliveryFee)}</Row>}
        <Row label="Нийт" strong>
          <span data-testid="quote-total">{formatMnt(quote.total)}</span>
        </Row>
        <Row label={`Урьдчилгаа (${quote.depositPercent}%)`}>
          <span data-testid="quote-deposit">{formatMnt(quote.deposit)}</span>
        </Row>
        <Row label="Үлдэгдэл (бэлэн болоход)">{formatMnt(quote.total - quote.deposit)}</Row>
      </dl>
      {quote.note && (
        <p className="mt-2 whitespace-pre-line text-sm text-stone-700" data-testid="quote-note">
          {quote.note}
        </p>
      )}
    </section>
  );
}

export function OrderSummary({ order, audience }: { order: OrderDetail; audience: "customer" | "baker" }) {
  const estimate = (order.estimate ?? {}) as Estimate;
  return (
    <>
      <section className="mt-6 space-y-1 rounded-lg border border-stone-200 bg-white p-4 text-sm">
        <h2 className="mb-2 font-semibold">Дэлгэрэнгүй</h2>
        <dl className="space-y-1">
          {audience === "baker" && <Row label="Захиалагч">{order.customer.name}</Row>}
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
          <h2 className="mb-2 font-semibold">{audience === "baker" ? "Захиалагчийн сонголт (тооцоолуур)" : "Таны сонголт (тооцоолуур)"}</h2>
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
          {!order.currentQuote && isOpen(order.status) && audience === "customer" && (
            <p className="mt-2 text-xs text-stone-500">Эцсийн үнийг тогооч санал болгоно.</p>
          )}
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
            {order.kind === "products" && (
              <Row label={order.deliveryFee > 0 ? "Нийт (хүргэлттэй)" : "Нийт"} strong>
                <span data-testid="items-total">{formatMnt(order.items.reduce((s, i) => s + i.unitPrice * i.qty, 0) + order.deliveryFee)}</span>
              </Row>
            )}
          </dl>
        </section>
      )}

      {(order.note || order.referenceKeys.length > 0) && (
        <section className="mt-4 rounded-lg border border-stone-200 bg-white p-4 text-sm">
          <h2 className="mb-2 font-semibold">Загвар</h2>
          {order.note && (
            <p className="whitespace-pre-line text-stone-700" data-testid="order-note">
              {order.note}
            </p>
          )}
          {order.referenceKeys.length > 0 && (
            <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5" data-testid="reference-images">
              {order.referenceKeys.map((key) => (
                <li key={key}>
                  {/* Plain <img>: the image optimizer would fetch without the viewer's cookie and cache publicly. */}
                  <a href={`/orders/media/${key}`} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/orders/media/${key}`} alt="Загварын зураг" className="aspect-square w-full rounded-lg object-cover" />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}

export function OrderHistory({ events, kind = "custom" }: { events: OrderDetail["events"]; kind?: OrderDetail["kind"] }) {
  return (
    <section className="mt-6">
      <h2 className="font-semibold">Түүх</h2>
      <ol className="mt-2 space-y-2 border-l-2 border-stone-200 pl-4 text-sm" data-testid="order-history">
        {events.map((e) => (
          <li key={e.id}>
            <span className="font-medium">{eventLabel(e, kind)}</span>
            <span className="ml-2 text-stone-500">{when(e.at)}</span>
            {e.reason && <span className="block text-stone-600">{e.reason}</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** "Урьдчилгаа хүлээж байна": when the 24-hour window ends and how long is left (as of this render). */
export function DepositDue({ dueAt, deposit, audience, now = new Date() }: { dueAt: Date; deposit: number; audience: "customer" | "baker"; now?: Date }) {
  const left = Math.max(0, dueAt.getTime() - now.getTime());
  const hours = Math.floor(left / 3_600_000);
  const minutes = Math.floor((left % 3_600_000) / 60_000);
  return (
    <section className="mt-6 rounded-lg border border-emerald-300 bg-emerald-50 p-4 text-sm" data-testid="deposit-due">
      <p className="font-semibold text-emerald-900">
        Урьдчилгаа {formatMnt(deposit)} — {ubMonthDayTime(dueAt)} хүртэл
      </p>
      <p className="mt-1 text-emerald-900">
        Үлдсэн хугацаа: <span data-testid="deposit-left">{hours} цаг {minutes} мин</span>. Хугацаандаа төлөгдөхгүй бол захиалга автоматаар хаагдана.
      </p>
      <p className="mt-1 text-xs text-stone-600">
        {audience === "customer" ? "QPay-ээр банкны аппаасаа төлнө." : "Төлбөр орж ирэхэд захиалга \"Хийж байна\" болж, танд мэдэгдэл очно."}
      </p>
    </section>
  );
}

/** What was paid on the order (both sides). Late payments show as refunded or being refunded. */
export function PaymentHistory({ payments }: { payments: PaymentLine[] }) {
  if (payments.length === 0) return null;
  return (
    <section className="mt-4 rounded-lg border border-stone-200 bg-white p-4 text-sm" data-testid="payment-history">
      <h2 className="mb-2 font-semibold">Төлбөр</h2>
      <dl className="space-y-1">
        {payments.map((p, i) => (
          <Row key={i} label={`${p.purpose === "deposit" ? "Урьдчилгаа" : "Үлдэгдэл"} · ${ubMonthDayTime(p.paidAt)}`}>
            {formatMnt(p.amount)}
            {(p.late || p.refunded) && <span className="ml-1 text-xs text-stone-500">({p.refunded ? "буцаасан" : "буцаагдана"})</span>}
          </Row>
        ))}
      </dl>
    </section>
  );
}
