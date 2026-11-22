import Link from "next/link";
import type { PublicReview } from "@/modules/reviews";

const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ulaanbaatar", year: "numeric", month: "2-digit", day: "2-digit" });

/**
 * "★ 4.8 · 23 үнэлгээ" under the bakery name; tapping it opens the reviews (a <details>, so it works without JS).
 * Only stars, the comment, an abbreviated name and the date are public (SPEC-reviews.md).
 */
export function RatingSummary({
  slug,
  summary,
  reviews,
  more,
  shown,
  open,
}: {
  slug: string;
  summary: { average: number; count: number };
  reviews: PublicReview[];
  more: boolean;
  shown: number;
  open: boolean;
}) {
  return (
    <details id="rating" className="group mt-2" open={open} data-testid="rating">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-sm hover:bg-amber-100">
        <span className="text-amber-500">★</span>
        <span className="font-semibold" data-testid="rating-average">
          {summary.average.toFixed(1)}
        </span>
        <span className="text-stone-600">· {summary.count} үнэлгээ</span>
        <span aria-hidden className="text-xs text-stone-500 transition group-open:rotate-180">▾</span>
      </summary>
      <ul className="mt-3 divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white" data-testid="public-reviews">
        {reviews.map((r, i) => (
          <li key={i} className="px-4 py-3" data-testid="public-review">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-base leading-none text-amber-500" aria-label={`${r.rating} од`}>
                {"★".repeat(r.rating)}
                <span className="text-stone-300">{"★".repeat(5 - r.rating)}</span>
              </span>
              <span className="text-xs text-stone-500">
                {r.author} · {ymd.format(r.createdAt)}
                {r.edited && " · Засварласан"}
              </span>
            </div>
            {r.comment && <p className="mt-1 whitespace-pre-line break-words text-sm text-stone-800">{r.comment}</p>}
          </li>
        ))}
      </ul>
      {more && (
        <Link href={`/b/${slug}?reviews=${shown + 20}#rating`} scroll={false} className="mt-2 inline-block text-sm text-amber-800 underline" data-testid="more-reviews">
          Цааш үзэх
        </Link>
      )}
    </details>
  );
}
