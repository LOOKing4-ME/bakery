"use client";

import { startTransition, useActionState, useState } from "react";
import { buttonClass } from "@/components/ui/styles";
import { type CakeSetupState, saveCakeKindAction } from "@/modules/cake-builder/actions";

export type FormRow = { key: string; label: string; hint?: string; on: boolean; price: number; minGrams: number | null };

type Props = { kind: string; rows: FormRow[]; priceLabel: string; tiers: boolean; preview: string };

/**
 * One kind's checkboxes and prices (canvas "15 · Торт, сонголт, үнэ"). Every row is sent, ticked or not, so unticking
 * is saved too. The price field shows only for ticked rows; a tier also takes the smallest cake it fits.
 */
export function KindForm({ kind, rows, priceLabel, tiers, preview }: Props) {
  const [state, action, pending] = useActionState<CakeSetupState, FormData>(saveCakeKindAction, {});
  const [on, setOn] = useState<Record<string, boolean>>(Object.fromEntries(rows.map((r) => [r.key, r.on])));
  const all = rows.every((r) => on[r.key]);
  return (
    <form
      // Not action={…}: React resets the form after an action, which unticks the controlled checkboxes and drops typed prices.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      data-testid="cake-kind-form"
      className="flex flex-col pb-40"
    >
      <input type="hidden" name="kind" value={kind} />
      <div className="mb-1 flex justify-end">
        <button type="button" onClick={() => setOn(Object.fromEntries(rows.map((r) => [r.key, !all])))} className="min-h-11 px-1 text-sm font-bold text-brand">
          {all ? "Бүгдийг арилгах" : "Бүгдийг сонгох"}
        </button>
      </div>
      <ul>
        {rows.map((r) => (
          <li key={r.key} className="flex min-h-16 flex-wrap items-center gap-3.5 border-b border-line py-2">
            <input type="hidden" name="key" value={r.key} />
            <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3.5">
              <input
                type="checkbox"
                name={`on:${r.key}`}
                checked={on[r.key]}
                onChange={(e) => setOn({ ...on, [r.key]: e.target.checked })}
                className="size-6 shrink-0 accent-[var(--color-ink)]"
              />
              <span className="min-w-0">
                <span className={`block text-base ${on[r.key] ? "font-bold" : "font-medium text-muted"}`}>{r.label}</span>
                {r.hint && <span className="block text-xs text-muted">{r.hint}</span>}
              </span>
            </label>
            {/* Kept in the form when unticked, so the price comes back on the next tick. */}
            <div className={`flex gap-2 ${on[r.key] ? "" : "hidden"}`}>
              {tiers && (
                <label className="flex h-11 w-28 items-center gap-1 rounded-xl border-[1.5px] border-line px-3">
                  <span className="sr-only">{r.label}: хамгийн бага жин (грамм)</span>
                  <input name={`grams:${r.key}`} inputMode="numeric" defaultValue={r.minGrams ?? ""} placeholder="—" className="min-w-0 flex-1 bg-transparent text-right text-[15px] font-bold outline-none" />
                  <span className="text-sm text-muted">г</span>
                </label>
              )}
              <label className="flex h-11 w-[120px] items-center gap-1 rounded-xl border-[1.5px] border-line px-3">
                <span className="sr-only">
                  {r.label}: {priceLabel}
                </span>
                <input name={`price:${r.key}`} inputMode="numeric" defaultValue={r.price ? r.price.toLocaleString("en-US") : ""} placeholder="0" className="min-w-0 flex-1 bg-transparent text-right text-[15px] font-bold outline-none" />
                <span className="text-[15px] text-muted">₮</span>
              </label>
            </div>
          </li>
        ))}
      </ul>
      <div className="fixed inset-x-0 bottom-nav z-30 mb-3">
        <div className="mx-auto flex max-w-md flex-col items-center gap-1 px-6">
          <p role="status" className={`min-h-5 text-sm font-bold ${state.error ? "text-danger" : "text-success"}`}>
            {state.error ?? (state.saved ? "Хадгалагдлаа." : "")}
          </p>
          <button type="submit" disabled={pending} className={buttonClass("primary", "h-[60px] w-full text-[17px]")}>
            {pending ? "Хадгалж байна…" : "Хадгалах"}
          </button>
          <a href={preview} className="flex min-h-11 items-center text-sm font-semibold">
            Захиалагчийн нүдээр харах
          </a>
        </div>
      </div>
    </form>
  );
}
