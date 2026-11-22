import Link from "next/link";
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
      <Link href="/dashboard" className="text-sm text-stone-500 hover:text-stone-800">
        ← Самбар
      </Link>
      <h1 className="mt-2 text-2xl font-semibold">Үнэлгээ</h1>
      <p className="mt-2 text-lg" data-testid="rating-summary">
        {summary ? (
          <>
            <span className="text-amber-500">★</span> {summary.average.toFixed(1)} · {summary.count} үнэлгээ
          </>
        ) : (
          <span className="text-stone-600">Одоогоор үнэлгээ алга.</span>
        )}
      </p>
      <p className="mt-1 text-sm text-stone-600">Бэйкерийн хуудсанд дундаж од харагдаж, дарахад сэтгэгдлүүд (захиалагчийн нэрийн товчлолтой) дэлгэгдэнэ.</p>
      {reviews.length > 0 && (
        <ul className="mt-6 divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white">
          {reviews.map((r) => (
            <li key={r.id} className="px-4 py-3" data-testid="review">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Stars value={r.rating} size="text-base" />
                <span className="text-xs text-stone-500">
                  {r.author} · {ubMonthDayTime(r.createdAt)}
                  {r.edited && " · Засварласан"}
                </span>
              </div>
              {r.comment && <p className="mt-1 whitespace-pre-line break-words text-sm text-stone-800">{r.comment}</p>}
              <div className="mt-1 flex flex-wrap gap-3 text-xs">
                <Link href={`/dashboard/orders/${r.code}`} className="font-mono text-amber-800 hover:underline">
                  {r.code}
                </Link>
                {r.hidden && <span className="text-red-700">Админ нуусан</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
