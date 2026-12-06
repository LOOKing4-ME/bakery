import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { chipClass } from "@/components/ui/styles";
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
  // hasOwn, not `in`: "function toString() { [native code] }" must not pick a tab.
  const tab: InboxTab = raw && Object.hasOwn(INBOX_TABS, raw) ? (raw as InboxTab) : "new";
  const now = new Date();
  const counts = await bakeryOrderCounts(user.bakeryId!, now);
  const orders = await listBakeryOrders(user.bakeryId!, tab, now, user.id);

  return (
    <div>
      <PageHeader title="Захиалга" back={{ href: "/dashboard", label: "Самбар руу буцах" }} />

      <nav className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]" aria-label="Захиалгын төлөв">
        {(Object.keys(TAB_LABELS) as InboxTab[]).map((t) => (
          <Link
            key={t}
            href={t === "new" ? "/dashboard/orders" : `/dashboard/orders?tab=${t}`}
            aria-current={t === tab ? "page" : undefined}
            data-testid={`tab-${t}`}
            className={chipClass(t === tab)}
          >
            {TAB_LABELS[t]} <span className="ml-1 opacity-80">{counts[t]}</span>
          </Link>
        ))}
      </nav>

      {orders.length === 0 ? (
        <div className="mt-5">
          <EmptyState data-testid="no-orders">Энд захиалга алга.</EmptyState>
        </div>
      ) : (
        <ul className="mt-6 space-y-3" data-testid="order-list">
          {orders.map((o) => (
            <li key={o.code}>
              <Link
                href={`/dashboard/orders/${o.code}`}
                className="block rounded-3xl bg-surface p-4 shadow-card"
                data-testid="order-row"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-sm font-extrabold">{o.code}</span>
                  <span className="flex flex-wrap gap-2">
                    <UnreadBadge count={o.unread} />
                    <StatusBadge status={o.status} audience="baker" />
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap justify-between gap-2 text-[15px]">
                  <span className="font-bold">{ymd(o.eventDate)}</span>
                  <span className="text-muted">{o.customerName}</span>
                </div>
                <div className="mt-1 flex flex-wrap justify-between gap-2 text-[15px] text-muted">
                  <span>{o.kind === "custom" ? "Өөрийн торт" : "Бэлэн бүтээгдэхүүн"}</span>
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
