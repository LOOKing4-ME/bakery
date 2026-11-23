"use client";

import { startTransition, useActionState, useState } from "react";
import { formatMnt } from "@/lib/money";
import { type BakerFormState, acceptProductsAction, declineOrderAction, sendQuoteAction } from "@/modules/custom-order/baker-actions";
import { inputClass } from "@/components/ui/styles";
import { FormError, SubmitButton } from "@/app/(public)/auth-ui";

// Sent from onSubmit inside a transition: React's reset after a <form action> would wipe what the
// тогооч typed when the server refuses it.
function submitWith(action: (data: FormData) => void) {
  return (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => action(data));
  };
}

type QuoteProps = { code: string; estimate: number | null; initialPrice: number; deliveryFee: number; depositPercent: number; requote: boolean };

export function QuoteForm(p: QuoteProps) {
  const [state, action, pending] = useActionState<BakerFormState, FormData>(sendQuoteAction, {});
  const [price, setPrice] = useState(String(p.initialPrice));
  const cake = /^\d{1,9}$/.test(price.trim()) ? Number(price.trim()) : null;
  const total = cake === null ? null : cake + p.deliveryFee;
  const deposit = total === null ? null : Math.ceil((total * p.depositPercent) / 100);
  const differs = cake !== null && p.estimate !== null && cake !== p.estimate;

  return (
    <form action={action} onSubmit={submitWith(action)} className="space-y-3" data-testid="quote-form">
      <input type="hidden" name="code" value={p.code} />
      <label className="block text-[15px]">
        <span className="mb-1.5 block font-extrabold">Тортны үнэ (₮)</span>
        <input
          name="cakePrice"
          inputMode="numeric"
          required
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          className={inputClass}
        />
        {p.estimate !== null && <span className="mt-1 block text-xs text-muted">Тооцоолуурын дүн: {formatMnt(p.estimate)}</span>}
      </label>
      <label className="block text-[15px]">
        <span className="mb-1.5 block font-extrabold">Тайлбар {differs ? "(заавал — үнэ өөр байна)" : "(заавал биш)"}</span>
        <textarea name="note" rows={3} maxLength={500} required={differs} className={inputClass} placeholder="Юу нэмэгдсэн, хасагдсан гэх мэт" />
      </label>
      {total !== null && deposit !== null && (
        <dl className="space-y-1 rounded-2xl bg-page p-3 text-sm" data-testid="quote-preview">
          {p.deliveryFee > 0 && (
            <div className="flex justify-between">
              <dt className="text-muted">Хүргэлт</dt>
              <dd>{formatMnt(p.deliveryFee)}</dd>
            </div>
          )}
          <div className="flex justify-between font-extrabold">
            <dt>Нийт</dt>
            <dd>{formatMnt(total)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted">Урьдчилгаа ({p.depositPercent}%)</dt>
            <dd>{formatMnt(deposit)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted">Үлдэгдэл</dt>
            <dd>{formatMnt(total - deposit)}</dd>
          </div>
        </dl>
      )}
      <FormError message={state.error} />
      {state.saved && (
        <p role="status" className="rounded-2xl bg-success-soft px-4 py-3 text-[15px] font-bold text-success" data-testid="quote-sent">
          Санал илгээгдлээ. Захиалагчид мэдэгдэл очлоо.
        </p>
      )}
      <SubmitButton pending={pending}>{pending ? "Илгээж байна…" : p.requote ? "Саналаа шинэчлэх" : "Санал илгээх"}</SubmitButton>
    </form>
  );
}

export function DeclineForm({ code }: { code: string }) {
  const [state, action, pending] = useActionState<BakerFormState, FormData>(declineOrderAction, {});
  return (
    <form action={action} onSubmit={submitWith(action)} className="space-y-3" data-testid="decline-form">
      <input type="hidden" name="code" value={code} />
      <label className="block text-[15px]">
        <span className="mb-1.5 block font-extrabold">Татгалзах шалтгаан</span>
        <textarea name="reason" rows={2} minLength={5} maxLength={500} required className={inputClass} placeholder="Захиалагчид мэдэгдлээр очно" />
      </label>
      <FormError message={state.error} />
      <button
        type="submit"
        disabled={pending}
        className="min-h-12 w-full rounded-full border-2 border-danger px-5 font-extrabold text-danger hover:bg-danger-soft disabled:opacity-60"
      >
        {pending ? "Илгээж байна…" : "Татгалзах"}
      </button>
    </form>
  );
}

/** Takes a ready-made product order at its fixed prices: straight to awaiting deposit. */
export function AcceptProductsForm({ code, total, deposit }: { code: string; total: number; deposit: number }) {
  const [state, action, pending] = useActionState<BakerFormState, FormData>(acceptProductsAction, {});
  return (
    <form action={action} onSubmit={submitWith(action)} className="space-y-3" data-testid="accept-products-form">
      <input type="hidden" name="code" value={code} />
      <p className="text-sm text-muted">
        Нийт {formatMnt(total)}. Хүлээж авмагц захиалагч урьдчилгаа {formatMnt(deposit)}-ийг 24 цагийн дотор төлнө.
      </p>
      <FormError message={state.error} />
      <SubmitButton pending={pending}>{pending ? "Илгээж байна…" : "Захиалгыг хүлээж авах"}</SubmitButton>
    </form>
  );
}
