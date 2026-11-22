import Link from "next/link";
import { notFound } from "next/navigation";
import { formatMnt } from "@/lib/money";
import { ubMonthDayTime } from "@/lib/ub-time";
import { BAKER_STATUS, EVENT_LABEL } from "@/modules/custom-order";
import { requireRole } from "@/modules/identity";
import { orderForAdmin } from "@/modules/platform-admin";

export const metadata = { title: "Захиалга" };

type Props = { params: Promise<{ code: string }> };

const LEDGER = { deposit: "Урьдчилгаа", balance: "Үлдэгдэл", refund: "Буцаалт", forfeit: "Үлдээсэн урьдчилгаа", payout: "Шилжүүлэг" } as const;
const REFUND = { pending: "хүлээгдэж буй", done: "буцаасан", failed: "QPay татгалзсан", manual: "гараар буцаах" } as const;

// Read-only. The chat is not shown here: an admin reads it only through the order's dispute, where it is logged.
export default async function AdminOrderPage({ params }: Props) {
  await requireRole("admin");
  const o = await orderForAdmin((await params).code);
  if (!o) notFound();

  return (
    <main className="space-y-5 text-sm">
      <Link href="/admin/orders" className="text-stone-500 hover:text-stone-800">
        ← Захиалга
      </Link>
      <div>
        <h1 className="font-mono text-2xl font-semibold" data-testid="admin-order-code">
          {o.code}
        </h1>
        <p className="text-stone-600">
          <span data-testid="admin-order-status">{BAKER_STATUS[o.status]}</span> ·{" "}
          <Link href={`/admin/bakeries/${o.bakerySlug}`} className="hover:underline">
            {o.bakery}
          </Link>{" "}
          · захиалагч {o.customerName} {o.customerPhone && `(${o.customerPhone})`}
        </p>
        <p className="text-stone-600">
          Огноо {o.eventDate.toISOString().slice(0, 10)}
          {o.quote && ` · нийт ${formatMnt(o.quote.total)}, урьдчилгаа ${formatMnt(o.quote.deposit)}`}
        </p>
        {o.closedReason && <p className="mt-1 text-stone-700">{o.closedReason}</p>}
      </div>

      {o.dispute && (
        <p className="rounded-lg border border-red-200 bg-red-50 p-3" data-testid="admin-order-dispute">
          Маргаан ({o.dispute.status === "open" ? "нээлттэй" : "шийдсэн"}): {o.dispute.reason}{" "}
          <Link href={`/admin/disputes/${o.dispute.id}`} className="font-medium text-red-800 underline">
            Маргаан ба чат
          </Link>
        </p>
      )}

      <section className="rounded-lg border border-stone-200 bg-white p-4">
        <h2 className="font-semibold">Төлбөр</h2>
        {o.payments.length === 0 ? (
          <p className="mt-1 text-stone-600">Төлбөр алга.</p>
        ) : (
          <ul className="mt-1 space-y-1" data-testid="admin-order-payments">
            {o.payments.map((p, i) => (
              <li key={i}>
                {p.purpose === "deposit" ? "Урьдчилгаа" : "Үлдэгдэл"} {formatMnt(p.amount)} · {ubMonthDayTime(p.paidAt)}
                {p.late && " · хоцорсон"}
                {p.refunds.map((r, j) => (
                  <span key={j} className="text-stone-600">
                    {" "}
                    · буцаалт {formatMnt(r.amount)} ({REFUND[r.status]}
                    {r.bankRef && `, ${r.bankRef}`})
                  </span>
                ))}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-lg border border-stone-200 bg-white p-4">
        <h2 className="font-semibold">Ledger</h2>
        <ul className="mt-1 space-y-1">
          {o.ledger.map((l, i) => (
            <li key={i} className="flex justify-between gap-3">
              <span>
                {LEDGER[l.type]} · {ubMonthDayTime(l.at)}
              </span>
              <span>{formatMnt(l.amount, { sign: true })}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-lg border border-stone-200 bg-white p-4">
        <h2 className="font-semibold">Түүх</h2>
        <ol className="mt-1 space-y-1">
          {o.events.map((e, i) => (
            <li key={i}>
              {ubMonthDayTime(e.at)} · {EVENT_LABEL[e.to]}
              {e.reason && <span className="text-stone-600"> — {e.reason}</span>}
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
