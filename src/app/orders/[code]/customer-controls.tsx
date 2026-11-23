"use client";

import { useActionState, useState } from "react";
import { formatMnt } from "@/lib/money";
import { type OrderActionState, acceptQuoteAction, cancelOrderAction } from "@/modules/custom-order/actions";
import { buttonClass } from "@/components/ui/styles";
import { FormError, SubmitButton } from "@/app/(public)/auth-ui";

export function AcceptQuote({ code, quoteId, deposit }: { code: string; quoteId: string; deposit: number }) {
  const [state, action, pending] = useActionState<OrderActionState, FormData>(acceptQuoteAction, {});
  return (
    <form action={action} className="space-y-1.5" data-testid="accept-form">
      <input type="hidden" name="code" value={code} />
      {/* The quote that is on screen: accepting fails if the тогооч has replaced it since. */}
      <input type="hidden" name="quoteId" value={quoteId} />
      <FormError message={state.error} />
      <SubmitButton pending={pending}>{pending ? "Илгээж байна…" : "Саналыг зөвшөөрөх"}</SubmitButton>
      <p className="text-center text-xs text-muted">Зөвшөөрснөөс хойш 24 цагийн дотор урьдчилгаа {formatMnt(deposit)}-ийг төлнө.</p>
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
        className="min-h-11 text-[15px] text-muted underline"
        data-testid="cancel-start"
      >
        Захиалга цуцлах
      </button>
    );
  }
  return (
    <form action={action} className="space-y-3 rounded-3xl bg-danger-soft p-4" data-testid="cancel-form">
      <input type="hidden" name="code" value={code} />
      <p className="text-sm text-danger">Захиалгаа цуцлах уу? Буцаах боломжгүй.</p>
      <FormError message={state.error} />
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending}
          className={buttonClass("danger")}
        >
          {pending ? "Цуцалж байна…" : "Тийм, цуцлах"}
        </button>
        <button type="button" onClick={() => setConfirming(false)} className={buttonClass("soft")}>
          Үгүй
        </button>
      </div>
    </form>
  );
}
