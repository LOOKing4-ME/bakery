import type { AdminActionType, BakeryStatus } from "@prisma/client";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { listActions } from "@/modules/bakery-admin";
import { BANKS, type BankCode, requireRole, reviewBakery } from "@/modules/identity";
import { listBakeryImages } from "@/modules/storefront";
import { ApproveForm, ImageToggle, ReviewToggle, SuspendForm, UnsuspendForm } from "./admin-forms";
import { listBakeryReviews, ratingSummary } from "@/modules/reviews";

const STATUS: Record<BakeryStatus, { label: string; className: string }> = {
  draft: { label: "Ноорог", className: "bg-stone-200 text-stone-800" },
  pending: { label: "Шалгагдаж байна", className: "bg-amber-100 text-amber-900" },
  approved: { label: "Нээлттэй", className: "bg-green-100 text-green-800" },
  suspended: { label: "Түр хаагдсан", className: "bg-red-100 text-red-800" },
};

const ACTIONS: Record<AdminActionType, string> = {
  approve: "Баталсан",
  reverify_bank: "Данс баталгаажуулсан",
  suspend: "Түр хаасан",
  unsuspend: "Дахин нээсэн",
  hide_image: "Зураг нуусан",
  unhide_image: "Зураг харуулсан",
  reveal_payout_account: "Шилжүүлэхээр дансыг харсан",
  record_payout: "Шилжүүлэг бүртгэсэн",
  hide_review: "Үнэлгээ нуусан",
  unhide_review: "Үнэлгээ харуулсан",
  resolve_dispute: "Маргаан шийдсэн",
  retry_refund: "Буцаалтыг дахин оролдсон",
  record_manual_refund: "Гараар буцаасныг бүртгэсэн",
  view_order_chat: "Маргаантай захиалгын чатыг харсан",
  feature_add: "Нүүрний «Санал болгож буй»-д нэмсэн",
  feature_remove: "«Санал болгож буй»-гаас хассан",
  feature_move: "«Санал болгож буй»-н дарааллыг сольсон",
};

const KIND = { logo: "Лого", cover: "Нүүр зураг", portfolio: "Портфолио", product: "Бүтээгдэхүүн" } as const;
const LEGAL: Record<string, string> = { individual: "Хувь хүн", llc: "ХХК" };

// Admins work in Ulaanbaatar time.
const when = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ulaanbaatar",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export default async function AdminBakeryPage({ params }: { params: Promise<{ slug: string }> }) {
  await requireRole("admin");
  const { slug } = await params;
  const review = await reviewBakery(slug);
  if (!review.ok) notFound();
  const b = review.value;
  const [images, history, reviews, rating] = await Promise.all([listBakeryImages(b.id), listActions(b.id), listBakeryReviews(b.id), ratingSummary(b.id)]);

  const canApprove = b.complete && (b.status === "pending" || (b.status === "approved" && !b.bankVerified));
  const rows: [string, string | null][] = [
    ["Эзний утас", b.ownerPhone],
    ["Хаяг", b.address],
    ["Хэлбэр", b.legalType ? LEGAL[b.legalType] : null],
    ["Регистр", b.registerNo],
    ["Банк", b.bank ? BANKS[b.bank as BankCode] : null],
    ["Данс", b.accountMasked],
    ["Данс эзэмшигч", b.accountHolder],
    ["Данс баталгаажсан", b.bankVerified ? "Тийм" : "Үгүй"],
  ];

  return (
    <div className="space-y-6">
      <Link href="/admin" className="text-sm text-stone-500 hover:text-stone-800">
        ← Дараалал
      </Link>

      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">{b.name}</h1>
        <span data-testid="admin-status" className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS[b.status].className}`}>
          {STATUS[b.status].label}
        </span>
        <Link href={`/b/${b.slug}`} className="text-sm text-amber-800 underline">
          /b/{b.slug} харах
        </Link>
      </header>

      {b.status === "suspended" && b.suspendedReason && (
        <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900" data-testid="admin-suspended-reason">
          Түр хаасан шалтгаан: {b.suspendedReason}
        </p>
      )}

      <section className="rounded-lg border border-stone-200 bg-white p-4" aria-labelledby="check-title">
        <h2 id="check-title" className="font-semibold">
          Шалгах мэдээлэл
        </h2>
        <p className="mt-1 text-sm text-stone-600">Данс эзэмшигчийн нэр регистртэй (хувь хүн эсвэл компани) таарч байгааг шалгана уу.</p>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-stone-500">{label}</dt>
              <dd>{value ?? "—"}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="space-y-4 rounded-lg border border-stone-200 bg-white p-4" aria-labelledby="decide-title">
        <h2 id="decide-title" className="font-semibold">
          Шийдвэр
        </h2>
        {!b.complete && b.status !== "suspended" && (
          <p className="text-sm text-stone-600">Профайл бүрэн бөглөгдөөгүй тул батлах боломжгүй.</p>
        )}
        {canApprove && (
          <ApproveForm
            slug={b.slug}
            version={b.reviewedVersion.toISOString()}
            label={b.status === "pending" ? "Батлах" : "Данс баталгаажуулах"}
          />
        )}
        {(b.status === "approved" || b.status === "pending") && <SuspendForm slug={b.slug} />}
        {b.status === "suspended" && <UnsuspendForm slug={b.slug} />}
      </section>

      <section className="rounded-lg border border-stone-200 bg-white p-4" aria-labelledby="images-title">
        <h2 id="images-title" className="font-semibold">
          Зургууд ({images.length})
        </h2>
        {images.length === 0 ? (
          <p className="mt-2 text-sm text-stone-600">Зураг алга.</p>
        ) : (
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {images.map((img) => (
              <li key={img.key} data-testid="admin-image" className="space-y-1">
                <div className={`relative aspect-square overflow-hidden rounded-lg bg-stone-100 ${img.hidden ? "opacity-40" : ""}`}>
                  {/* Admin-only route: hidden images are 404 on /media for everyone else. */}
                  <Image src={`/admin/media/${img.key}`} alt={img.label} fill unoptimized className="object-cover" />
                </div>
                <p className="truncate text-xs text-stone-600">
                  {KIND[img.kind]}
                  {img.label !== KIND[img.kind] && ` · ${img.label}`}
                  {img.hidden && <span className="ml-1 font-medium text-red-700">(нуусан)</span>}
                </p>
                <ImageToggle slug={b.slug} imageKey={img.key} hidden={img.hidden} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-lg border border-stone-200 bg-white p-4" aria-labelledby="reviews-title">
        <h2 id="reviews-title" className="font-semibold">
          Үнэлгээ {rating && <span className="font-normal text-stone-600">· ★ {rating.average.toFixed(1)} · {rating.count}</span>}
        </h2>
        {reviews.length === 0 ? (
          <p className="mt-2 text-sm text-stone-600">Үнэлгээ алга.</p>
        ) : (
          <ul className="mt-2 divide-y divide-stone-200 text-sm">
            {reviews.map((r) => (
              <li key={r.id} className="flex items-start justify-between gap-3 py-2" data-testid="admin-review">
                <div className="min-w-0">
                  <span className="text-amber-500">{"★".repeat(r.rating)}</span>
                  <span className="ml-2 text-xs text-stone-500">
                    {r.author} · {r.code}
                    {r.hidden && " · нуусан"}
                  </span>
                  {r.comment && <p className="mt-1 whitespace-pre-line break-words text-stone-800">{r.comment}</p>}
                </div>
                <ReviewToggle slug={b.slug} reviewId={r.id} hidden={r.hidden} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-lg border border-stone-200 bg-white p-4" aria-labelledby="history-title">
        <h2 id="history-title" className="font-semibold">
          Түүх
        </h2>
        {history.length === 0 ? (
          <p className="mt-2 text-sm text-stone-600">Одоогоор админы үйлдэл алга.</p>
        ) : (
          <ol className="mt-3 space-y-2 text-sm">
            {history.map((h) => (
              <li key={h.id} data-testid="history-row" className="border-l-2 border-stone-200 pl-3">
                <span className="font-medium">{ACTIONS[h.action]}</span>
                <span className="text-stone-500"> · {h.adminLabel} · {when.format(h.createdAt)}</span>
                {h.reason && <p className="text-stone-700">Шалтгаан: {h.reason}</p>}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
