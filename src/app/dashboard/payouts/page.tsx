import { PageHeader } from "@/components/ui/page-header";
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
      <PageHeader title="Орлого" back={{ href: "/dashboard", label: "Самбар руу буцах" }} />
      <dl className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-3xl bg-surface shadow-card p-4">
          <dt className="text-sm text-muted">Шилжүүлэхэд бэлэн</dt>
          <dd className="mt-1 text-xl font-extrabold" data-testid="payable">{formatMnt(p.payable)}</dd>
        </div>
        <div className="rounded-3xl bg-surface shadow-card p-4">
          <dt className="text-sm text-muted">Хүлээгдэж буй</dt>
          <dd className="mt-1 text-xl font-extrabold" data-testid="held">{formatMnt(p.held)}</dd>
        </div>
      </dl>
      <p className="mt-3 text-sm text-muted">
        Захиалгыг хүлээлгэж өгснөөс 48 цагийн дараа мөнгө шилжүүлэхэд бэлэн болж, платформ таны дансанд шилжүүлнэ.
        {p.account && (
          <>
            {" "}Данс: {p.account.bank} •••• {p.account.accountLast4}
            {!p.account.verified && <span className="text-danger"> (баталгаажаагүй — шилжүүлэг хүлээгдэнэ)</span>}
          </>
        )}
      </p>
      <h2 className="mt-6 text-lg font-extrabold">Шилжүүлсэн</h2>
      {p.payouts.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Одоогоор шилжүүлэг алга.</p>
      ) : (
        <ul className="mt-2 divide-y divide-line rounded-3xl bg-surface shadow-card text-sm">
          {p.payouts.map((x, i) => (
            <li key={i} className="flex justify-between gap-3 px-4 py-2" data-testid="payout">
              <span>
                {ubMonthDayTime(x.at)} · <span className="text-muted">{x.bankRef}</span>
              </span>
              <span className="font-bold">{formatMnt(x.amount)}</span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
