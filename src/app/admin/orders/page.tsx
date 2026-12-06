import type { OrderStatus } from "@prisma/client";
import Link from "next/link";
import { buttonClass, inputClass } from "@/components/ui/styles";
import { formatMnt } from "@/lib/money";
import { ubMonthDayTime } from "@/lib/ub-time";
import { BAKER_STATUS } from "@/modules/custom-order";
import { adminQueueCounts, requireRole } from "@/modules/identity";
import { payoutQueue } from "@/modules/payments";
import { type AdminOrderRow, listDisputes, listOpenRefunds, listOrdersForAdmin } from "@/modules/platform-admin";

export const metadata = { title: "Захиалга" };

type Props = { searchParams: Promise<{ q?: string; status?: string; page?: string }> };

// The board's columns (canvas "18 · Админ самбар"). Closed orders (declined, cancelled, expired) are found by status.
const COLUMNS: { title: string; statuses: OrderStatus[] }[] = [
  { title: "Хүсэлт", statuses: ["requested", "quoted", "awaiting_deposit"] },
  { title: "Хийж байна", statuses: ["in_progress"] },
  { title: "Бэлэн", statuses: ["awaiting_balance", "ready"] },
  { title: "Хүлээлгэж өгсөн", statuses: ["handed_over"] },
];

export default async function AdminOrdersPage({ searchParams }: Props) {
  await requireRole("admin");
  const params = await searchParams;
  const searching = Boolean(params.q || params.status);
  const [{ items, page, pages }, disputes, queue, payouts, refunds] = await Promise.all([
    listOrdersForAdmin({ q: params.q, status: params.status, page: Number.parseInt(params.page ?? "1", 10) }),
    listDisputes(),
    adminQueueCounts(),
    payoutQueue(),
    listOpenRefunds(),
  ]);
  const openDisputes = disputes.filter((d) => d.status === "open").length;
  const href = (p: number) => {
    const s = new URLSearchParams();
    if (params.q) s.set("q", params.q);
    if (params.status) s.set("status", params.status);
    if (p > 1) s.set("page", String(p));
    return `/admin/orders${s.size ? `?${s}` : ""}`;
  };

  return (
    <main className="flex flex-col gap-9">
      <div className="flex flex-col gap-2">
        <h1 className="text-[32px] font-extrabold tracking-tight">Захиалга</h1>
        <p className="text-[15px] text-muted">Төлөв нь төлбөр, тогоочийн үйлдлээр өөрчлөгдөнө.</p>
      </div>

      <section aria-label="Анхаарах зүйл" className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <div className="col-span-2 flex flex-col gap-3.5 rounded-[1.25rem] border-[1.5px] border-ink px-[22px] py-5 lg:col-span-1">
          <span className="flex items-baseline justify-between">
            <span className="text-[15px] font-bold">Маргаан</span>
            <span className="text-[28px] font-extrabold">{openDisputes}</span>
          </span>
          <Link href="/admin/disputes" className={buttonClass("primary", "min-h-10 text-sm")}>
            Шийдвэрлэх
          </Link>
        </div>
        <Stat n={queue.review} label="Шалгах бэйкери" href="/admin/bakeries" />
        <Stat n={payouts.length} label="Шилжүүлэг хүлээгдэж буй" href="/admin/payouts" />
        <Stat n={refunds.length} label="Буцаалт" href="/admin/refunds" />
      </section>

      <form className="flex flex-wrap gap-2" role="search">
        <input name="q" defaultValue={params.q} placeholder="Захиалгын код" aria-label="Захиалгын код" className={`${inputClass.replace("w-full", "")} w-44`} />
        <select name="status" defaultValue={params.status ?? ""} aria-label="Төлөв" className={inputClass.replace("w-full", "w-auto")}>
          <option value="">Бүх төлөв</option>
          {Object.entries(BAKER_STATUS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <button type="submit" className={buttonClass("primary")}>
          Хайх
        </button>
        {searching && (
          <Link href="/admin/orders" className={buttonClass("soft")}>
            Самбар руу
          </Link>
        )}
      </form>

      {items.length === 0 ? (
        <p className="text-muted">Захиалга олдсонгүй.</p>
      ) : searching ? (
        <ul className="flex flex-col gap-3">
          {items.map((o) => (
            <li key={o.code}>
              <Card order={o} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="-mx-4 overflow-x-auto px-4">
          <div className="grid min-w-[940px] grid-cols-4 gap-5">
            {COLUMNS.map((c) => {
              const rows = items.filter((o) => c.statuses.includes(o.status));
              return (
                <section key={c.title} aria-label={c.title} className="flex flex-col gap-3">
                  <h2 className="mb-1 flex justify-between text-sm font-bold">
                    <span>{c.title}</span>
                    <span className="text-muted">{rows.length}</span>
                  </h2>
                  {rows.map((o) => (
                    <Card key={o.code} order={o} />
                  ))}
                </section>
              );
            })}
          </div>
        </div>
      )}

      {pages > 1 && (
        <nav className="flex justify-between text-sm font-bold" aria-label="Хуудас">
          {page > 1 ? <Link href={href(page - 1)}>← Өмнөх</Link> : <span />}
          <span className="text-muted">
            {page}/{pages}
          </span>
          {page < pages ? <Link href={href(page + 1)}>Дараах →</Link> : <span />}
        </nav>
      )}
    </main>
  );
}

function Stat({ n, label, href }: { n: number; label: string; href: string }) {
  return (
    <Link href={href} className="press flex flex-col gap-1.5 rounded-[1.25rem] bg-surface px-[22px] py-5">
      <span className="text-[28px] font-extrabold">{n}</span>
      <span className="text-sm text-muted">{label}</span>
    </Link>
  );
}

function Card({ order: o }: { order: AdminOrderRow }) {
  return (
    <Link href={`/admin/orders/${o.code}`} data-testid="admin-order-row" className="press flex flex-col gap-1.5 rounded-[1.125rem] bg-surface px-[18px] py-4">
      <span className="flex justify-between gap-2 text-xs text-muted">
        <span className="font-mono">{o.code}</span>
        <span>{ubMonthDayTime(o.createdAt)}</span>
      </span>
      <span className="text-base font-extrabold [overflow-wrap:anywhere]">{o.customer}</span>
      <span className="text-[13px] text-muted">
        {o.bakery} · {BAKER_STATUS[o.status]}
        {o.disputed && <span className="font-bold text-danger"> · маргаантай</span>}
      </span>
      {o.total > 0 && <span className="mt-1 text-[15px] font-extrabold">{formatMnt(o.total)}</span>}
    </Link>
  );
}
