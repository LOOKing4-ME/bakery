import Link from "next/link";
import { formatMnt } from "@/lib/money";
import { ubMonthDayTime } from "@/lib/ub-time";
import { requireRole } from "@/modules/identity";
import { bakeryPayouts } from "@/modules/payments";

export const metadata = { title: "Орлого" };

export default async function BakerPayoutsPage() {
  const user = await requireRole("baker");
  const p = await bakeryPayouts(user.bakeryId!);

  return (
    <main>
      <Link href="/dashboard" className="text-sm text-stone-500 hover:text-stone-800">
        ← Самбар
      </Link>
      <h1 className="mt-2 text-2xl font-semibold">Орлого</h1>
      <dl className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-lg border border-stone-200 bg-white p-4">
          <dt className="text-sm text-stone-600">Шилжүүлэхэд бэлэн</dt>
          <dd className="mt-1 text-xl font-semibold" data-testid="payable">{formatMnt(p.payable)}</dd>
        </div>
        <div className="rounded-lg border border-stone-200 bg-white p-4">
          <dt className="text-sm text-stone-600">Хүлээгдэж буй</dt>
          <dd className="mt-1 text-xl font-semibold" data-testid="held">{formatMnt(p.held)}</dd>
        </div>
      </dl>
      <p className="mt-3 text-sm text-stone-600">
        Захиалгыг хүлээлгэж өгснөөс 48 цагийн дараа мөнгө шилжүүлэхэд бэлэн болж, платформ таны дансанд шилжүүлнэ.
        {p.account && (
          <>
            {" "}Данс: {p.account.bank} •••• {p.account.accountLast4}
            {!p.account.verified && <span className="text-red-700"> (баталгаажаагүй — шилжүүлэг хүлээгдэнэ)</span>}
          </>
        )}
      </p>
      <h2 className="mt-6 font-semibold">Шилжүүлсэн</h2>
      {p.payouts.length === 0 ? (
        <p className="mt-2 text-sm text-stone-600">Одоогоор шилжүүлэг алга.</p>
      ) : (
        <ul className="mt-2 divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white text-sm">
          {p.payouts.map((x, i) => (
            <li key={i} className="flex justify-between gap-3 px-4 py-2" data-testid="payout">
              <span>
                {ubMonthDayTime(x.at)} · <span className="text-stone-500">{x.bankRef}</span>
              </span>
              <span className="font-medium">{formatMnt(x.amount)}</span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
