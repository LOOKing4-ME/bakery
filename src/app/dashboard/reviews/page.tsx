import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { ubMonthDayTime } from "@/lib/ub-time";
import { requireRole } from "@/modules/identity";
import { listBakeryReviews, ratingSummary } from "@/modules/reviews";
import { Stars } from "@/app/orders/[code]/review-form";

export const metadata = { title: "Үнэлгээ" };

export default async function BakerReviewsPage() {
  const user = await requireRole("baker");
  const [summary, reviews] = await Promise.all([ratingSummary(user.bakeryId!), listBakeryReviews(user.bakeryId!)]);

  return (
    <main>
      <PageHeader title="Үнэлгээ" back={{ href: "/dashboard", label: "Самбар руу буцах" }} />
      <p className="mt-2 text-lg" data-testid="rating-summary">
        {summary ? (
          <>
            <span className="text-caramel">★</span> {summary.average.toFixed(1)} · {summary.count} үнэлгээ
          </>
        ) : (
          <span className="text-muted">Одоогоор үнэлгээ алга.</span>
        )}
      </p>
      <p className="mt-1 text-sm text-muted">Бэйкерийн хуудсанд дундаж од харагдаж, дарахад сэтгэгдлүүд (захиалагчийн нэрийн товчлолтой) дэлгэгдэнэ.</p>
      {reviews.length > 0 && (
        <ul className="mt-6 divide-y divide-line rounded-3xl bg-surface shadow-card">
          {reviews.map((r) => (
            <li key={r.id} className="px-4 py-3" data-testid="review">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Stars value={r.rating} size="text-base" />
                <span className="text-xs text-muted">
                  {r.author} · {ubMonthDayTime(r.createdAt)}
                  {r.edited && " · Засварласан"}
                </span>
              </div>
              {r.comment && <p className="mt-1 whitespace-pre-line break-words text-sm text-ink">{r.comment}</p>}
              <div className="mt-1 flex flex-wrap gap-3 text-xs">
                <Link href={`/dashboard/orders/${r.code}`} className="font-mono text-brand hover:underline">
                  {r.code}
                </Link>
                {r.hidden && <span className="text-danger">Админ нуусан</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
