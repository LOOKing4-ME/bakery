import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClass, cardClass, chipClass } from "@/components/ui/styles";
import { formatMnt } from "@/lib/money";
import { activeFirst, isDone, listCustomerOrders } from "@/modules/custom-order";
import { requireUser } from "@/modules/identity";
import { reviewedCodes } from "@/modules/reviews";
import { StatusBadge, UnreadBadge } from "./status-badge";

export const metadata: Metadata = { title: "Миний захиалга" };

const ymd = (d: Date) => d.toISOString().slice(0, 10);

export default async function MyOrders({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireUser();
  const done = (await searchParams).tab === "done";
  const [all, reviewed] = await Promise.all([listCustomerOrders(user.id), reviewedCodes(user.id)]);
  const orders = done ? all.filter((o) => isDone(o.status)) : activeFirst(all);

  return (
    <>
      <h1 className="pt-2 text-[28px] font-extrabold leading-tight">Захиалгууд</h1>
      <nav aria-label="Захиалгын төлөв" className="mt-3 flex gap-2">
        <Link href="/orders" aria-current={done ? undefined : "page"} className={chipClass(!done)}>
          Идэвхтэй
        </Link>
        <Link href="/orders?tab=done" aria-current={done ? "page" : undefined} className={chipClass(done)} data-testid="tab-done">
          Дууссан
        </Link>
      </nav>

      {orders.length === 0 ? (
        <div className="mt-5">
          <EmptyState data-testid="no-orders">
            <p>{done ? "Дууссан захиалга алга байна." : "Идэвхтэй захиалга алга байна."}</p>
            <Link href="/" className={buttonClass("soft", "mt-4")}>
              Бэйкери хайх
            </Link>
          </EmptyState>
        </div>
      ) : (
        <ul className="mt-4 space-y-3.5" data-testid="order-list">
          {orders.map((o) => (
            <li key={o.code}>
              <Link href={`/orders/${o.code}`} className={`press flex gap-3.5 p-3.5 ${cardClass}`} data-testid="order-row">
                <span className="flex h-[104px] w-[92px] shrink-0 items-center justify-center overflow-hidden rounded-[1.125rem] bg-tint text-brand">
                  {o.photoKey ? (
                    // eslint-disable-next-line @next/next/no-img-element -- private photo, see order-summary.tsx
                    <img src={`/orders/media/${o.photoKey}`} alt="" loading="lazy" className="size-full object-cover" />
                  ) : (
                    <svg aria-hidden viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 20h16M5 20v-7.5A2.5 2.5 0 0 1 7.5 10h9a2.5 2.5 0 0 1 2.5 2.5V20M5 14.5c1.7 1.6 3.3 1.6 4.7 0 1.5 1.6 3.1 1.6 4.6 0 1.4 1.6 3 1.6 4.7 0M12 10V6.5M12 3.5v.2" />
                    </svg>
                  )}
                </span>
                <span className="flex min-w-0 flex-1 flex-col items-start">
                  <span className="text-lg font-extrabold leading-snug [overflow-wrap:anywhere]">{o.bakeryName}</span>
                  <span className="text-[15px] text-muted">{o.kind === "custom" ? "Өөрийн торт" : "Бэлэн бүтээгдэхүүн"}</span>
                  <span className="text-sm text-muted">
                    <span className="font-mono">{o.code}</span> · {ymd(o.eventDate)}
                  </span>
                  <span className="text-[15px] font-bold">{formatMnt(o.total)}</span>
                  <span className="mt-1.5 flex flex-wrap gap-1.5">
                    <StatusBadge status={o.status} kind={o.kind} />
                    <UnreadBadge count={o.unread} />
                    {o.status === "handed_over" && !reviewed.has(o.code) && (
                      <span className="rounded-full bg-brand px-3 py-1 text-sm font-extrabold text-on-brand">Үнэлгээ өгөх</span>
                    )}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
