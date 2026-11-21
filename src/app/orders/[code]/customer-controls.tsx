"use client";

import { useActionState, useState } from "react";
import { formatMnt } from "@/lib/money";
import { type OrderActionState, acceptQuoteAction, cancelOrderAction } from "@/modules/custom-order/actions";
import { FormError, SubmitButton } from "@/app/(public)/auth-ui";

export function AcceptQuote({ code, quoteId, deposit }: { code: string; quoteId: string; deposit: number }) {
  const [state, action, pending] = useActionState<OrderActionState, FormData>(acceptQuoteAction, {});
  return (
    <form action={action} className="mt-3 space-y-2" data-testid="accept-form">
      <input type="hidden" name="code" value={code} />
      {/* The quote that is on screen: accepting fails if the тогооч has replaced it since. */}
      <input type="hidden" name="quoteId" value={quoteId} />
      <FormError message={state.error} />
      <SubmitButton pending={pending}>{pending ? "Илгээж байна…" : "Саналыг зөвшөөрөх"}</SubmitButton>
      <p className="text-xs text-stone-600">Зөвшөөрснөөс хойш 24 цагийн дотор урьдчилгаа {formatMnt(deposit)}-ийг төлнө.</p>
    </form>
  );
}

export function CancelOrder({ code }: { code: string }) {
  const [state, action, pending] = useActionState<OrderActionState, FormData>(cancelOrderAction, {});
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="text-sm text-stone-600 underline hover:text-red-700"
        data-testid="cancel-start"
      >
        Захиалга цуцлах
      </button>
    );
  }
  return (
    <form action={action} className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3" data-testid="cancel-form">
      <input type="hidden" name="code" value={code} />
      <p className="text-sm text-red-900">Захиалгаа цуцлах уу? Буцаах боломжгүй.</p>
      <FormError message={state.error} />
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-red-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-60"
        >
          {pending ? "Цуцалж байна…" : "Тийм, цуцлах"}
        </button>
        <button type="button" onClick={() => setConfirming(false)} className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm">
          Үгүй
        </button>
      </div>
    </form>
  );
}
