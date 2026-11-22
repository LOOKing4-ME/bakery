import Link from "next/link";
import { formatMnt } from "@/lib/money";
import { ubMonthDayTime } from "@/lib/ub-time";
import { requireRole } from "@/modules/identity";
import { listOpenRefunds } from "@/modules/platform-admin";
import { ManualRefund, RetryRefund } from "../admin-forms-pa";

export const metadata = { title: "Буцаалт" };

export default async function AdminRefundsPage() {
  await requireRole("admin");
  const rows = await listOpenRefunds();
  return (
    <main>
      <Link href="/admin" className="text-sm text-stone-500 hover:text-stone-800">
        ← Админ
      </Link>
      <h1 className="mt-2 text-2xl font-semibold">Буцаалт</h1>
      <p className="mt-1 text-sm text-stone-600">
        QPay татгалзсан буцаалтыг дахин оролдох, эсвэл банкаар гараар буцаагаад гүйлгээний дугаартай нь бүртгэнэ. Хэсэгчилсэн буцаалт үргэлж
        гараар. Захиалагчийн дансыг утсаар тодруулна.
      </p>
      {rows.length === 0 ? (
        <p className="mt-6 text-stone-600" data-testid="no-refunds">
          Шийдэх буцаалт алга.
        </p>
      ) : (
        <ul className="mt-6 space-y-3">
          {rows.map((r) => (
            <li key={r.id} className="space-y-2 rounded-lg border border-stone-200 bg-white p-4 text-sm" data-testid="refund-row">
              <div className="flex flex-wrap justify-between gap-2">
                <Link href={`/admin/orders/${r.code}`} className="font-mono hover:underline">
                  {r.code}
                </Link>
                <strong>{formatMnt(r.amount)}</strong>
              </div>
              <p className="text-stone-600">
                {r.status === "failed" ? "QPay татгалзсан" : "Гараар буцаах"} · {r.reason} · {ubMonthDayTime(r.createdAt)}
              </p>
              <div className="flex flex-wrap items-end gap-3">
                {r.status === "failed" && <RetryRefund refundId={r.id} />}
                <ManualRefund refundId={r.id} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
