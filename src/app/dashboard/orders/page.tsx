import type { Metadata } from "next";
import Link from "next/link";
import { formatMnt } from "@/lib/money";
import { INBOX_TABS, type InboxTab, bakeryOrderCounts, listBakeryOrders } from "@/modules/custom-order";
import { requireRole } from "@/modules/identity";
import { StatusBadge, UnreadBadge } from "@/app/orders/status-badge";

export const metadata: Metadata = { title: "Захиалга" };

const TAB_LABELS: Record<InboxTab, string> = {
  new: "Шинэ",
  quoted: "Санал илгээсэн",
  awaiting: "Урьдчилгаа хүлээж буй",
  making: "Хийж байна",
  ready: "Бэлэн",
  closed: "Хаагдсан",
};

const ymd = (d: Date) => d.toISOString().slice(0, 10);

type Props = { searchParams: Promise<{ tab?: string }> };

export default async function BakerInbox({ searchParams }: Props) {
  const user = await requireRole("baker");
  const raw = (await searchParams).tab;
  // hasOwn, not `in`: "toString" must not pick a tab.
  const tab: InboxTab = raw && Object.hasOwn(INBOX_TABS, raw) ? (raw as InboxTab) : "new";
  const now = new Date();
  const counts = await bakeryOrderCounts(user.bakeryId!, now);
  const orders = await listBakeryOrders(user.bakeryId!, tab, now, user.id);

  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/dashboard" className="text-sm text-stone-500 hover:text-stone-800">
        ← Самбар
      </Link>
      <h1 className="mt-4 text-2xl font-semibold">Захиалга</h1>

      <nav className="mt-4 flex flex-wrap gap-2 text-sm" aria-label="Захиалгын төлөв">
        {(Object.keys(TAB_LABELS) as InboxTab[]).map((t) => (
          <Link
            key={t}
            href={t === "new" ? "/dashboard/orders" : `/dashboard/orders?tab=${t}`}
            aria-current={t === tab ? "page" : undefined}
            data-testid={`tab-${t}`}
            className={`rounded-full border px-3 py-1 ${t === tab ? "border-amber-700 bg-amber-700 text-white" : "border-stone-300 hover:bg-stone-100"}`}
          >
            {TAB_LABELS[t]} <span className="ml-1 opacity-80">{counts[t]}</span>
          </Link>
        ))}
      </nav>

      {orders.length === 0 ? (
        <p className="mt-6 rounded-lg border border-dashed border-stone-300 p-6 text-center text-stone-600" data-testid="no-orders">
          Энд захиалга алга.
        </p>
      ) : (
        <ul className="mt-6 space-y-3" data-testid="order-list">
          {orders.map((o) => (
            <li key={o.code}>
              <Link
                href={`/dashboard/orders/${o.code}`}
                className="block rounded-lg border border-stone-200 bg-white p-4 hover:border-amber-600"
                data-testid="order-row"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-sm font-semibold">{o.code}</span>
                  <span className="flex flex-wrap gap-2">
                    <UnreadBadge count={o.unread} />
                    <StatusBadge status={o.status} audience="baker" />
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap justify-between gap-2 text-sm">
                  <span className="font-medium">{ymd(o.eventDate)}</span>
                  <span className="text-stone-600">{o.customerName}</span>
                </div>
                <div className="mt-1 flex flex-wrap justify-between gap-2 text-sm text-stone-600">
                  <span>{o.kind === "custom" ? "Custom торт" : "Бэлэн бүтээгдэхүүн"}</span>
                  <span>{formatMnt(o.total)}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
