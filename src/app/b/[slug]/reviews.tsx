import Link from "next/link";
import { cardClass } from "@/components/ui/styles";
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
    <details id="rating" className="group mt-3" open={open} data-testid="rating">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-full bg-field px-4 text-[15px]">
        <span aria-hidden className="text-caramel">★</span>
        <span className="font-extrabold" data-testid="rating-average">
          {summary.average.toFixed(1)}
        </span>
        <span className="text-muted">· {summary.count} үнэлгээ</span>
        <span aria-hidden className="text-sm text-muted transition group-open:rotate-180">▾</span>
      </summary>
      <ul className={`mt-3 divide-y divide-line ${cardClass}`} data-testid="public-reviews">
        {reviews.map((r, i) => (
          <li key={i} className="px-4 py-3" data-testid="public-review">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span role="img" className="text-base leading-none text-caramel" aria-label={`${r.rating} од`}>
                {"★".repeat(r.rating)}
                <span className="text-line">{"★".repeat(5 - r.rating)}</span>
              </span>
              <span className="text-xs text-muted">
                {r.author} · {ymd.format(r.createdAt)}
                {r.edited && " · Засварласан"}
              </span>
            </div>
            {r.comment && <p className="mt-1 whitespace-pre-line break-words text-[15px]">{r.comment}</p>}
          </li>
        ))}
      </ul>
      {more && (
        <Link href={`/b/${slug}?reviews=${shown + 20}#rating`} scroll={false} className="mt-1 inline-flex min-h-11 items-center font-bold text-brand underline" data-testid="more-reviews">
          Цааш үзэх
        </Link>
      )}
    </details>
  );
}
