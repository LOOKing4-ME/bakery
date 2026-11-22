import Link from "next/link";
import { ubMonthDayTime } from "@/lib/ub-time";
import { requireRole } from "@/modules/identity";
import { listDisputes } from "@/modules/platform-admin";

export const metadata = { title: "Маргаан" };

const STATUS = { open: "Нээлттэй", refunded: "Бүтэн буцаасан", partially_refunded: "Хэсэгчлэн буцаасан", rejected: "Татгалзсан" } as const;

export default async function AdminDisputesPage() {
  await requireRole("admin");
  const rows = await listDisputes();
  return (
    <main>
      <Link href="/admin" className="text-sm text-stone-500 hover:text-stone-800">
        ← Админ
      </Link>
      <h1 className="mt-2 text-2xl font-semibold">Маргаан</h1>
      {rows.length === 0 ? (
        <p className="mt-6 text-stone-600">Маргаан алга.</p>
      ) : (
        <ul className="mt-6 divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white">
          {rows.map((d) => (
            <li key={d.id}>
              <Link href={`/admin/disputes/${d.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-stone-50" data-testid="dispute-row">
                <span>
                  <span className="font-mono">{d.code}</span> · {d.bakery}
                </span>
                <span className={`text-xs ${d.status === "open" ? "font-semibold text-red-700" : "text-stone-500"}`}>
                  {STATUS[d.status]} · {ubMonthDayTime(d.createdAt)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
