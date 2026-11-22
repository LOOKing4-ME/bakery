"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import { REVIEW_LIMITS } from "@/modules/reviews/limits";
import { type ReviewFormState, submitReviewAction } from "@/modules/reviews/actions";
import { FormError } from "@/app/(public)/auth-ui";

type Existing = { rating: number; comment: string; hidden: boolean } | null;

export function Stars({ value, size = "text-xl" }: { value: number; size?: string }) {
  return (
    <span className={`${size} leading-none tracking-tight text-amber-500`} aria-label={`${value} од`}>
      {"★".repeat(value)}
      <span className="text-stone-300">{"★".repeat(5 - value)}</span>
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
      <section className="mt-6 rounded-lg border border-stone-200 bg-white p-4" data-testid="my-review">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">Таны үнэлгээ</h2>
          <button type="button" onClick={() => setEditing(true)} className="text-sm text-amber-800 underline" data-testid="edit-review">
            Засах
          </button>
        </div>
        <div className="mt-2">
          <Stars value={existing.rating} />
        </div>
        {existing.comment && <p className="mt-2 whitespace-pre-line text-sm text-stone-700">{existing.comment}</p>}
        {existing.hidden && <p className="mt-2 text-xs text-red-700">Админ нуусан — бэйкерийн хуудсанд харагдахгүй.</p>}
        {state.saved && <p className="mt-2 text-xs text-green-700">Хадгалагдлаа.</p>}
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
      className="mt-6 space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-4"
      data-testid="review-form"
    >
      <input type="hidden" name="code" value={code} />
      <h2 className="font-semibold">{existing ? "Үнэлгээгээ засах" : "Үнэлгээ өгөх"}</h2>
      <fieldset>
        <legend className="mb-1 text-sm font-medium">Од</legend>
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
              <span className={`block text-3xl leading-none ${Number(rating) >= n ? "text-amber-500" : "text-stone-300"} peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-amber-600`}>
                ★
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Сэтгэгдэл (заавал биш)</span>
        <textarea
          name="comment"
          rows={3}
          maxLength={REVIEW_LIMITS.comment}
          defaultValue={state.values?.comment ?? existing?.comment ?? ""}
          className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2"
        />
        <span className="mt-1 block text-xs text-stone-600">Бэйкерийн хуудсанд таны нэрийн товчлолтой олон нийтэд харагдана.</span>
      </label>
      <FormError message={state.error} />
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-amber-700 px-4 py-2.5 font-medium text-white hover:bg-amber-800 disabled:opacity-60"
      >
        {pending ? "Илгээж байна…" : existing ? "Хадгалах" : "Үнэлгээ илгээх"}
      </button>
    </form>
  );
}
