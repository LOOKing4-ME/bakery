"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import { REVIEW_LIMITS } from "@/modules/reviews/limits";
import { type ReviewFormState, submitReviewAction } from "@/modules/reviews/actions";
import { FormError } from "@/app/(public)/auth-ui";

type Existing = { rating: number; comment: string; hidden: boolean } | null;

export function Stars({ value, size = "text-xl" }: { value: number; size?: string }) {
  return (
    <span className={`${size} leading-none tracking-tight text-caramel`} role="img" aria-label={`${value} од`}>
      {"★".repeat(value)}
      <span className="text-line">{"★".repeat(5 - value)}</span>
    </span>
  );
}

/** The customer's rating of a handed-over order: 1–5 stars and an optional public comment; editable any time. */
export function ReviewForm({ code, existing }: { code: string; existing: Existing }) {
  const [state, action, pending] = useActionState<ReviewFormState, FormData>(submitReviewAction, {});
  const [editing, setEditing] = useState(!existing);
  const [rating, setRating] = useState(existing ? String(existing.rating) : "");
  // A saved edit goes back to showing the review (the page has reloaded it).
  useEffect(() => {
    if (state.saved) setEditing(false);
  }, [state.saved, state.at]);

  if (existing && !editing) {
    return (
      <section className="mt-6 rounded-3xl bg-surface shadow-card p-4" data-testid="my-review">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold">Таны үнэлгээ</h2>
          <button type="button" onClick={() => setEditing(true)} className="min-h-11 px-2 font-bold text-brand underline" data-testid="edit-review">
            Засах
          </button>
        </div>
        <div className="mt-2">
          <Stars value={existing.rating} />
        </div>
        {existing.comment && <p className="mt-2 whitespace-pre-line text-sm text-ink">{existing.comment}</p>}
        {existing.hidden && <p className="mt-2 text-xs text-danger">Админ нуусан — бэйкерийн хуудсанд харагдахгүй.</p>}
        {state.saved && <p className="mt-2 text-xs text-success">Хадгалагдлаа.</p>}
      </section>
    );
  }

  return (
    <form
      action={action}
      onSubmit={(e) => {
        // Sent inside a transition: a refused submit keeps what the customer typed (React resets <form action>).
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="mt-6 space-y-3 rounded-3xl bg-surface p-4 shadow-card"
      data-testid="review-form"
    >
      <input type="hidden" name="code" value={code} />
      <h2 className="text-lg font-extrabold">{existing ? "Үнэлгээгээ засах" : "Үнэлгээ өгөх"}</h2>
      <fieldset>
        <legend className="mb-1 text-sm font-bold">Од</legend>
        <div className="flex gap-1" role="radiogroup" aria-label="Од">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer">
              <input
                type="radio"
                name="rating"
                value={n}
                checked={rating === String(n)}
                onChange={() => setRating(String(n))}
                className="peer sr-only"
                aria-label={`${n} од`}
                required
              />
              <span className={`block px-1.5 py-1 text-4xl leading-none ${Number(rating) >= n ? "text-caramel" : "text-line"} peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-brand`}>
                ★
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block text-sm">
        <span className="mb-1 block font-bold">Сэтгэгдэл (заавал биш)</span>
        <textarea
          name="comment"
          rows={3}
          maxLength={REVIEW_LIMITS.comment}
          defaultValue={state.values?.comment ?? existing?.comment ?? ""}
          className="w-full min-h-12 rounded-2xl bg-field px-4 py-3 text-base"
        />
        <span className="mt-1 block text-xs text-muted">Бэйкерийн хуудсанд таны нэрийн товчлолтой олон нийтэд харагдана.</span>
      </label>
      <FormError message={state.error} />
      <button
        type="submit"
        disabled={pending}
        className="w-full inline-flex min-h-12 items-center justify-center rounded-full bg-brand px-5 py-2 text-center font-extrabold text-on-brand hover:bg-brand-deep disabled:opacity-60"
      >
        {pending ? "Илгээж байна…" : existing ? "Хадгалах" : "Үнэлгээ илгээх"}
      </button>
    </form>
  );
}
