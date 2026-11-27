import type { BakeryStatus } from "@prisma/client";
import Link from "next/link";
import { type AdminQueue, adminQueueCounts, listBakeriesForAdmin, requireRole } from "@/modules/identity";

export const metadata = { title: "Админ" };

const STATUS: Record<BakeryStatus, { label: string; className: string }> = {
  draft: { label: "Ноорог", className: "bg-stone-200 text-stone-800" },
  pending: { label: "Шалгагдаж байна", className: "bg-amber-100 text-amber-900" },
  approved: { label: "Нээлттэй", className: "bg-green-100 text-green-800" },
  suspended: { label: "Түр хаагдсан", className: "bg-red-100 text-red-800" },
};

const TABS: { key: AdminQueue | "all"; label: string }[] = [
  { key: "review", label: "Шалгах" },
  { key: "reverify", label: "Данс дахин шалгах" },
  { key: "all", label: "Бүх бэйкери" },
];

type Props = { searchParams: Promise<{ tab?: string; status?: string; q?: string; page?: string }> };

// hasOwn, not `in`: query values like "toString" must not reach the database.
const pick = <K extends string>(map: Record<K, unknown>, v?: string): K | undefined =>
  v && Object.hasOwn(map, v) ? (v as K) : undefined;

function href(params: { tab: string; status?: string; q?: string; page?: number }) {
  const s = new URLSearchParams();
  s.set("tab", params.tab);
  if (params.status) s.set("status", params.status);
  if (params.q) s.set("q", params.q);
  if (params.page && params.page > 1) s.set("page", String(params.page));
  return `/admin?${s}`;
}

export default async function AdminPage({ searchParams }: Props) {
  // Layouts don't re-run on client navigation between sibling pages, so each page guards itself too.
  const user = await requireRole("admin");
  const params = await searchParams;
  const tab = params.tab === "reverify" || params.tab === "all" ? params.tab : "review";
  const status = pick(STATUS, params.status);
  const q = (params.q ?? "").trim().slice(0, 80);
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const [counts, result] = await Promise.all([
    adminQueueCounts(),
    listBakeriesForAdmin(tab === "all" ? { status, q, page } : { queue: tab, page }),
  ]);

  return (
    <>
      <h1 className="text-2xl font-semibold">Админ</h1>
      <p className="mt-1 text-sm text-stone-600" data-testid="admin-greeting">
        {user.name}
      </p>
      <nav aria-label="Админы хэсгүүд" className="mt-3 flex flex-wrap gap-2 text-sm">
        <Link href="/admin/featured" className="rounded-lg border border-stone-300 px-3 py-1.5 font-medium hover:bg-stone-100" data-testid="admin-featured-link">
          Нүүр: санал болгож буй
        </Link>
        <Link href="/admin/payouts" className="rounded-lg border border-stone-300 px-3 py-1.5 font-medium hover:bg-stone-100" data-testid="admin-payouts-link">
          Тогоочид шилжүүлэх
        </Link>
        <Link href="/admin/orders" className="rounded-lg border border-stone-300 px-3 py-1.5 font-medium hover:bg-stone-100" data-testid="admin-orders-link">
          Захиалга
        </Link>
        <Link href="/admin/disputes" className="rounded-lg border border-stone-300 px-3 py-1.5 font-medium hover:bg-stone-100" data-testid="admin-disputes-link">
          Маргаан
        </Link>
        <Link href="/admin/refunds" className="rounded-lg border border-stone-300 px-3 py-1.5 font-medium hover:bg-stone-100" data-testid="admin-refunds-link">
          Буцаалт
        </Link>
      </nav>

      <nav aria-label="Хэсэг" className="mt-6 flex flex-wrap gap-2 border-b border-stone-200">
        {TABS.map((t) => {
          const count = t.key === "all" ? null : counts[t.key];
          const active = tab === t.key;
          return (
            <Link
              key={t.key}
              href={href({ tab: t.key })}
              aria-current={active ? "page" : undefined}
              data-testid={`tab-${t.key}`}
              className={`-mb-px border-b-2 px-3 py-2 text-sm ${
                active ? "border-amber-700 font-medium text-amber-900" : "border-transparent text-stone-600 hover:text-stone-900"
              }`}
            >
              {t.label}
              {count !== null && (
                <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${count > 0 ? "bg-amber-700 text-white" : "bg-stone-200"}`}>
                  {count}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {tab === "all" && (
        <form method="get" action="/admin" className="mt-4 flex flex-wrap items-end gap-3" aria-label="Хайлт">
          <input type="hidden" name="tab" value="all" />
          <label className="text-sm">
            <span className="mb-1 block font-medium">Нэр эсвэл хаяг</span>
            <input name="q" defaultValue={q} maxLength={80} className="rounded-lg border border-stone-300 bg-white px-3 py-2" />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Төлөв</span>
            <select name="status" defaultValue={status ?? ""} className="rounded-lg border border-stone-300 bg-white px-3 py-2">
              <option value="">Бүгд</option>
              {Object.entries(STATUS).map(([code, s]) => (
                <option key={code} value={code}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="rounded-lg bg-amber-700 px-4 py-2 font-medium text-white hover:bg-amber-800">
            Хайх
          </button>
        </form>
      )}

      {tab !== "all" && (
        <p className="mt-4 text-sm text-stone-600">
          {tab === "review"
            ? "Профайлаа бөглөсөн, шалгалт хүлээж буй бэйкериуд. Эрт ирсэн нь эхэнд."
            : "Нээлттэй боловч дансаа сольсон бэйкериуд. Шилжүүлэг хийхээс өмнө шалгана."}
        </p>
      )}

      {result.items.length === 0 ? (
        <p className="mt-6 rounded-lg bg-stone-100 p-6 text-center text-stone-600" data-testid="empty">
          Энд одоогоор бэйкери алга.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white">
          {result.items.map((b) => (
            <li key={b.id}>
              <Link
                href={`/admin/bakeries/${b.slug}`}
                data-testid="admin-row"
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-stone-50"
              >
                <span className="min-w-0">
                  <span className="font-medium">{b.name}</span>
                  <span className="ml-2 font-mono text-xs text-stone-500">/b/{b.slug}</span>
                </span>
                <span className="flex items-center gap-2 text-xs text-stone-500">
                  {b.createdAt.toISOString().slice(0, 10)}
                  <span className={`rounded-full px-2 py-0.5 font-medium ${STATUS[b.status].className}`}>
                    {STATUS[b.status].label}
                  </span>
                  {b.status === "approved" && !b.bankVerified && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-900">Данс шалгаагүй</span>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {result.pageCount > 1 && (
        <nav aria-label="Хуудаслалт" className="mt-4 flex items-center justify-center gap-4 text-sm">
          {result.page > 1 && (
            <Link href={href({ tab, status, q, page: result.page - 1 })} className="rounded-lg border border-stone-300 px-3 py-1.5">
              ← Өмнөх
            </Link>
          )}
          <span>
            {result.page} / {result.pageCount}
          </span>
          {result.page < result.pageCount && (
            <Link href={href({ tab, status, q, page: result.page + 1 })} className="rounded-lg border border-stone-300 px-3 py-1.5">
              Дараах →
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
