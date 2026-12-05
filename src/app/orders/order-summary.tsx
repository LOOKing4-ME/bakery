import { imageUrl } from "@/lib/images/store";
import { formatMnt } from "@/lib/money";
import { ubMonthDayTime } from "@/lib/ub-time";
import { type OrderDetail, eventLabel, isOpen } from "@/modules/custom-order";
import type { PaymentLine } from "@/modules/payments";
import { DISTRICTS, EVENT_TYPES } from "@/modules/storefront";
import { CakeView } from "@/app/b/[slug]/cake/cake-view";
import type { CakeSnapshot } from "@/modules/cake-builder/order";

// The parts of an order both sides see the same way: the customer page (/orders/<code>) and the
// тогооч page (/dashboard/orders/<code>).

type Estimate = { sizeName?: string; base?: number; lines?: { group: string; label: string; amount: number }[]; total?: number; cake?: CakeSnapshot };

const ymd = (d: Date) => d.toISOString().slice(0, 10);
const when = (d: Date) =>
  new Intl.DateTimeFormat("mn-MN", { timeZone: "Asia/Ulaanbaatar", dateStyle: "short", timeStyle: "short" }).format(d);

export function Row({ label, strong, children }: { label: string; strong?: boolean; children: React.ReactNode }) {
  return (
    <div className={`flex justify-between gap-4 ${strong ? "border-t border-line pt-1 font-extrabold" : ""}`}>
      <dt className="text-muted">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}

export function QuoteSummary({ quote, title, kind = "custom" }: { quote: NonNullable<OrderDetail["currentQuote"]>; title: string; kind?: OrderDetail["kind"] }) {
  return (
    <section className="mt-6 rounded-3xl bg-warn-soft p-4" data-testid="current-quote">
      <h2 className="text-lg font-extrabold">{title}</h2>
      <dl className="mt-2 space-y-1 text-[15px]">
        <Row label={kind === "products" ? "Бүтээгдэхүүн" : "Торт"}>{formatMnt(quote.cakePrice)}</Row>
        {quote.deliveryFee > 0 && <Row label="Хүргэлт">{formatMnt(quote.deliveryFee)}</Row>}
        <Row label="Нийт" strong>
          <span data-testid="quote-total">{formatMnt(quote.total)}</span>
        </Row>
        {/* Ready-made products are paid in full at once: no deposit or balance to show. */}
        {quote.deposit < quote.total && (
          <>
            <Row label={`Урьдчилгаа (${quote.depositPercent}%)`}>
              <span data-testid="quote-deposit">{formatMnt(quote.deposit)}</span>
            </Row>
            <Row label="Үлдэгдэл (бэлэн болоход)">{formatMnt(quote.total - quote.deposit)}</Row>
          </>
        )}
      </dl>
      {quote.note && (
        <p className="mt-2 whitespace-pre-line text-sm text-ink" data-testid="quote-note">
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
      <section className="mt-6 space-y-1 rounded-3xl bg-surface p-4 text-[15px] shadow-card">
        <h2 className="mb-2 text-lg font-extrabold">Дэлгэрэнгүй</h2>
        <dl className="space-y-1">
          {audience === "baker" && (
            <Row label="Захиалагч">
              <span className="inline-flex items-center gap-2">
                {order.customer.avatarKey && (
                  // eslint-disable-next-line @next/next/no-img-element -- a small public image
                  <img src={imageUrl(order.customer.avatarKey)} alt="" className="size-7 rounded-full object-cover" data-testid="customer-avatar" />
                )}
                {order.customer.name}
              </span>
            </Row>
          )}
          <Row label="Огноо">
            {ymd(order.eventDate)}
            {estimate.cake && `, ${estimate.cake.slot}`}
          </Row>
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
        <section className="mt-4 rounded-3xl bg-surface p-4 text-[15px] shadow-card" data-testid="estimate">
          <h2 className="mb-2 text-lg font-extrabold">
            {estimate.cake ? (audience === "baker" ? "Захиалагчийн торт" : "Таны торт") : audience === "baker" ? "Захиалагчийн сонголт (тооцоолуур)" : "Таны сонголт (тооцоолуур)"}
          </h2>
          {estimate.cake && (
            <div className="mb-3 flex flex-col gap-2" data-testid="cake-snapshot">
              <CakeView
                still
                look={{
                  shape: estimate.cake.shape,
                  grams: estimate.cake.grams,
                  tiers: Number(estimate.cake.tiers) || 1,
                  inner: estimate.cake.inner,
                  icing: estimate.cake.icing,
                  decorations: estimate.cake.decorations,
                  text: estimate.cake.text,
                  cut: false,
                }}
              />
              <p className="text-sm">{estimate.cake.labels.map((l) => l.label).join(" · ")}</p>
              {estimate.cake.text && <p className="text-sm">Бичиг: «{estimate.cake.text}»</p>}
              {estimate.cake.note && <p className="whitespace-pre-line text-sm text-muted">{estimate.cake.note}</p>}
            </div>
          )}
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
            <p className="mt-2 text-xs text-muted">Эцсийн үнийг тогооч санал болгоно.</p>
          )}
        </section>
      )}

      {order.items.length > 0 && (
        <section className="mt-4 rounded-3xl bg-surface p-4 text-[15px] shadow-card">
          <h2 className="mb-2 text-lg font-extrabold">Бүтээгдэхүүн</h2>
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
        <section className="mt-4 rounded-3xl bg-surface p-4 text-[15px] shadow-card">
          <h2 className="mb-2 text-lg font-extrabold">Загвар</h2>
          {order.note && (
            <p className="whitespace-pre-line text-ink" data-testid="order-note">
              {order.note}
            </p>
          )}
          {order.referenceKeys.length > 0 && (
            <ul className="mt-3 grid grid-cols-3 gap-2 " data-testid="reference-images">
              {order.referenceKeys.map((key) => (
                <li key={key}>
                  {/* Plain <img>: the image optimizer would fetch without the viewer's cookie and cache publicly. */}
                  <a href={`/orders/media/${key}`} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/orders/media/${key}`} alt="Загварын зураг" className="aspect-square w-full rounded-2xl object-cover" />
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
      <h2 className="text-lg font-extrabold">Түүх</h2>
      <ol className="mt-2 space-y-2 border-l-2 border-line pl-4 text-sm" data-testid="order-history">
        {events.map((e) => (
          <li key={e.id}>
            <span className="font-bold">{eventLabel(e, kind)}</span>
            <span className="ml-2 text-muted">{when(e.at)}</span>
            {e.reason && <span className="block text-muted">{e.reason}</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** "Урьдчилгаа хүлээж байна": when the 24-hour window ends and how long is left (as of this render). */
export function DepositDue({
  dueAt,
  deposit,
  audience,
  full = false,
  now = new Date(),
}: {
  dueAt: Date;
  deposit: number;
  audience: "customer" | "baker";
  /** The whole amount is due at once (ready-made products). */
  full?: boolean;
  now?: Date;
}) {
  const left = Math.max(0, dueAt.getTime() - now.getTime());
  const hours = Math.floor(left / 3_600_000);
  const minutes = Math.floor((left % 3_600_000) / 60_000);
  return (
    <section className="mt-6 rounded-3xl bg-warn-soft p-4 text-[15px] text-warn" data-testid="deposit-due">
      <p className="font-extrabold">
        {full ? "Төлбөр" : "Урьдчилгаа"} {formatMnt(deposit)} — {ubMonthDayTime(dueAt)} хүртэл
      </p>
      <p className="mt-1">
        Үлдсэн хугацаа: <span data-testid="deposit-left">{hours} цаг {minutes} мин</span>. Хугацаандаа төлөгдөхгүй бол захиалга автоматаар хаагдана.
      </p>
      <p className="mt-1 text-xs text-muted">
        {audience === "customer" ? "QPay-ээр банкны аппаасаа төлнө." : "Төлбөр орж ирэхэд захиалга \"Хийж байна\" болж, танд мэдэгдэл очно."}
      </p>
    </section>
  );
}

/** What was paid on the order (both sides). Late payments show as refunded or being refunded. */
export function PaymentHistory({ payments, full = false }: { payments: PaymentLine[]; full?: boolean }) {
  if (payments.length === 0) return null;
  return (
    <section className="mt-4 rounded-3xl bg-surface p-4 text-[15px] shadow-card" data-testid="payment-history">
      <h2 className="mb-2 text-lg font-extrabold">Төлбөр</h2>
      <dl className="space-y-1">
        {payments.map((p, i) => (
          <Row key={i} label={`${p.purpose === "deposit" ? (full ? "Төлбөр" : "Урьдчилгаа") : "Үлдэгдэл"} · ${ubMonthDayTime(p.paidAt)}`}>
            {formatMnt(p.amount)}
            {(p.late || p.refunded) && <span className="ml-1 text-xs text-muted">({p.refunded ? "буцаасан" : "буцаагдана"})</span>}
          </Row>
        ))}
      </dl>
    </section>
  );
}
