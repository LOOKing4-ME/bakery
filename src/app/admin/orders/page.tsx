import Link from "next/link";
import { ubMonthDayTime } from "@/lib/ub-time";
import { BAKER_STATUS } from "@/modules/custom-order";
import { requireRole } from "@/modules/identity";
import { listOrdersForAdmin } from "@/modules/platform-admin";

export const metadata = { title: "Захиалга" };

type Props = { searchParams: Promise<{ q?: string; status?: string; page?: string }> };

export default async function AdminOrdersPage({ searchParams }: Props) {
  await requireRole("admin");
  const params = await searchParams;
  const { items, page, pages } = await listOrdersForAdmin({
    q: params.q,
    status: params.status,
    page: Number.parseInt(params.page ?? "1", 10),
  });
  const href = (p: number) => {
    const s = new URLSearchParams();
    if (params.q) s.set("q", params.q);
    if (params.status) s.set("status", params.status);
    if (p > 1) s.set("page", String(p));
    return `/admin/orders${s.size ? `?${s}` : ""}`;
  };

  return (
    <main>
      <Link href="/admin" className="text-sm text-stone-500 hover:text-stone-800">
        ← Админ
      </Link>
      <h1 className="mt-2 text-2xl font-semibold">Захиалга</h1>
      <form className="mt-4 flex flex-wrap gap-2" role="search">
        <input name="q" defaultValue={params.q} placeholder="Захиалгын код" aria-label="Захиалгын код" className="w-40 rounded-lg border border-stone-300 px-3 py-2 text-sm" />
        <select name="status" defaultValue={params.status ?? ""} aria-label="Төлөв" className="rounded-lg border border-stone-300 px-3 py-2 text-sm">
          <option value="">Бүх төлөв</option>
          {Object.entries(BAKER_STATUS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <button type="submit" className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-medium text-white hover:bg-amber-800">
          Хайх
        </button>
      </form>
      {items.length === 0 ? (
        <p className="mt-6 text-stone-600">Захиалга олдсонгүй.</p>
      ) : (
        <ul className="mt-6 divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white text-sm">
          {items.map((o) => (
            <li key={o.code}>
              <Link href={`/admin/orders/${o.code}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 hover:bg-stone-50" data-testid="admin-order-row">
                <span>
                  <span className="font-mono">{o.code}</span> · {o.bakery}
                </span>
                <span className="text-xs text-stone-600">
                  {BAKER_STATUS[o.status]}
                  {o.disputed && <span className="ml-1 font-semibold text-red-700">· маргаантай</span>} · {ubMonthDayTime(o.createdAt)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav className="mt-4 flex justify-between text-sm" aria-label="Хуудас">
          {page > 1 ? <Link href={href(page - 1)}>← Өмнөх</Link> : <span />}
          <span className="text-stone-500">
            {page}/{pages}
          </span>
          {page < pages ? <Link href={href(page + 1)}>Дараах →</Link> : <span />}
        </nav>
      )}
    </main>
  );
}
