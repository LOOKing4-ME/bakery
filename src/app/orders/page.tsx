import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClass, cardClass } from "@/components/ui/styles";
import { formatMnt } from "@/lib/money";
import { type CustomerAction, type CustomerOrderRow, activeFirst, customerAction, customerStatus, isDone, listCustomerOrders } from "@/modules/custom-order";
import { requireUser } from "@/modules/identity";
import { reviewedCodes } from "@/modules/reviews";
import { UnreadBadge } from "./status-badge";

export const metadata: Metadata = { title: "Миний захиалга" };

/** "12 сарын 5": the event day as people say it. */
const day = (d: Date) => `${d.getUTCMonth() + 1} сарын ${d.getUTCDate()}`;

const ACTION: Record<CustomerAction, string> = {
  accept: "Үнийн санал харах",
  pay_deposit: "Урьдчилгаа төлөх",
  pay_balance: "Үлдэгдэл төлөх",
  review: "Үнэлгээ өгөх",
};

/** The customer's orders (SPEC-design-v2.md): those waiting for them first, as an outlined card with the one next step. */
export default async function MyOrders({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireUser();
  const done = (await searchParams).tab === "done";
  const [all, reviewed] = await Promise.all([listCustomerOrders(user.id), reviewedCodes(user.id)]);
  const active = activeFirst(all);
  const orders = done ? all.filter((o) => isDone(o.status)) : active;
  const tab = (on: boolean) => `flex h-11 items-center justify-center rounded-xl text-[15px] font-bold ${on ? "bg-surface shadow-[0_1px_4px_rgb(0_0_0/0.22)]" : ""}`;

  return (
    <div className="flex flex-col gap-7 px-2 pt-10">
      <h1 className="text-[30px] font-extrabold leading-tight tracking-tight">Захиалгууд</h1>
      <nav aria-label="Захиалгын төлөв" className="grid grid-cols-2 rounded-2xl bg-tint p-1">
        <Link href="/orders" aria-current={done ? undefined : "page"} className={tab(!done)}>
          Идэвхтэй{active.length > 0 && ` · ${active.length}`}
        </Link>
        <Link href="/orders?tab=done" aria-current={done ? "page" : undefined} className={tab(done)} data-testid="tab-done">
          Дууссан
        </Link>
      </nav>

      {orders.length === 0 ? (
        <EmptyState data-testid="no-orders">
          <p>{done ? "Дууссан захиалга одоогоор алга." : "Идэвхтэй захиалга алга байна."}</p>
          <Link href="/" className={buttonClass("soft", "mt-4")}>
            Бэйкери хайх
          </Link>
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-4" data-testid="order-list">
          {orders.map((o) => (
            <li key={o.code}>
              <Row order={o} action={customerAction(o.status, reviewed.has(o.code))} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Row({ order: o, action }: { order: CustomerOrderRow; action: CustomerAction | null }) {
  const what = o.kind === "custom" ? "Өөрийн торт" : "Бэлэн бүтээгдэхүүн";
  const top = (
    <span className="flex items-baseline justify-between gap-3">
      <span className="min-w-0 text-[17px] font-bold [overflow-wrap:anywhere]">{o.bakeryName}</span>
      <span className="shrink-0 text-sm text-muted">{day(o.eventDate)}</span>
    </span>
  );
  if (action) {
    return (
      <Link href={`/orders/${o.code}`} data-testid="order-row" className="press flex flex-col gap-4 rounded-3xl border-[1.5px] border-ink p-5">
        {top}
        <span className="text-sm text-muted">
          {what} · <span className="font-mono">{o.code}</span>
        </span>
        <UnreadBadge count={o.unread} />
        <span className="flex h-11 items-center justify-between rounded-full bg-brand px-4 text-[15px] font-bold text-on-brand">
          {ACTION[action]}
          {action === "accept" && ` · ${formatMnt(o.total)}`}
          <svg aria-hidden viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </span>
      </Link>
    );
  }
  const waiting = o.status === "requested";
  return (
    <Link href={`/orders/${o.code}`} data-testid="order-row" className={`press flex flex-col gap-2 p-5 ${cardClass}`}>
      {top}
      <span className="text-sm text-muted">
        {what} · <span className="font-mono">{o.code}</span> · {formatMnt(o.total)}
      </span>
      <span className={`mt-1 text-sm font-bold ${waiting || isDone(o.status) ? "text-muted" : ""}`} data-testid="order-status">
        <span aria-hidden>{waiting ? "○ " : "● "}</span>
        {customerStatus(o.status, o.kind)}
      </span>
      <UnreadBadge count={o.unread} />
    </Link>
  );
}
