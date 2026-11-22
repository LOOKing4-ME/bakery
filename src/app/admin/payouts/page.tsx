import Link from "next/link";
import { formatMnt } from "@/lib/money";
import { requireRole } from "@/modules/identity";
import { payoutQueue } from "@/modules/payments";
import { RecordPayoutForm, RevealAccount } from "./payout-forms";

export const metadata = { title: "Шилжүүлэг" };

// V1: transfers are made by hand at the bank, then recorded here (SPEC-payments.md).
export default async function AdminPayoutsPage() {
  await requireRole("admin"); // pages guard themselves too: layouts don't re-run on client navigation
  const rows = await payoutQueue();

  return (
    <main>
      <Link href="/admin" className="text-sm text-stone-500 hover:text-stone-800">
        ← Админ
      </Link>
      <h1 className="mt-2 text-2xl font-semibold">Тогоочид шилжүүлэх</h1>
      <p className="mt-1 text-sm text-stone-600">
        Хүлээлгэж өгснөөс 48 цагийн дараа мөнгө шилжүүлэх боломжтой болно. Банкаар шилжүүлээд гүйлгээний дугаартай нь энд бүртгэнэ.
      </p>
      {rows.length === 0 ? (
        <p className="mt-6 rounded-lg bg-white p-6 text-center text-stone-600" data-testid="no-payouts">
          Шилжүүлэх мөнгө алга.
        </p>
      ) : (
        <ul className="mt-6 space-y-4">
          {rows.map((r) => (
            <li key={r.bakeryId} className="rounded-lg border border-stone-200 bg-white p-4" data-testid="payout-row">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <Link href={`/admin/bakeries/${r.slug}`} className="font-semibold hover:underline">
                  {r.name}
                </Link>
                <span className="text-sm">
                  Шилжүүлэх: <strong data-testid="payable">{formatMnt(r.payable)}</strong>
                  {r.held > 0 && <span className="text-stone-500"> · хүлээгдэж буй {formatMnt(r.held)}</span>}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-stone-700">
                <span>
                  {r.bank ?? "Данс алга"} {r.accountLast4 && `•••• ${r.accountLast4}`}
                </span>
                {r.bankVerified ? (
                  <RevealAccount bakeryId={r.bakeryId} />
                ) : (
                  <span className="rounded bg-red-100 px-2 py-0.5 text-xs text-red-800">Данс баталгаажаагүй</span>
                )}
              </div>
              {r.bankVerified && r.payable > 0 && <RecordPayoutForm bakeryId={r.bakeryId} payable={r.payable} />}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
