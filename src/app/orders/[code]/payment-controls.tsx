"use client";

import { useActionState, useState } from "react";
import { formatMnt } from "@/lib/money";
import { type PaymentActionState, cancelPaidAction, checkPaymentAction, openInvoiceAction, simulatePaymentAction } from "@/modules/payments/actions";
import { buttonClass } from "@/components/ui/styles";
import { FormError, SubmitButton } from "@/app/(public)/auth-ui";

type Purpose = "deposit" | "balance";

export function OpenInvoice({ code, purpose, label }: { code: string; purpose: Purpose; label: string }) {
  const [state, action, pending] = useActionState<PaymentActionState, FormData>(openInvoiceAction, {});
  return (
    <form action={action} className="mt-3 space-y-2" data-testid="open-invoice-form">
      <input type="hidden" name="code" value={code} />
      <input type="hidden" name="purpose" value={purpose} />
      <FormError message={state.error} />
      <SubmitButton pending={pending}>{pending ? "QPay нэхэмжлэх үүсгэж байна…" : label}</SubmitButton>
    </form>
  );
}

/** "Төлбөр шалгах", and in development a button that pretends the bank paid. */
export function InvoiceActions({ code, purpose, simulate }: { code: string; purpose: Purpose; simulate: boolean }) {
  const [check, checkAction, checking] = useActionState<PaymentActionState, FormData>(checkPaymentAction, {});
  const [sim, simAction, simulating] = useActionState<PaymentActionState, FormData>(simulatePaymentAction, {});
  return (
    <div className="space-y-2">
      <FormError message={check.error ?? sim.error} />
      <form action={checkAction} data-testid="check-payment-form">
        <input type="hidden" name="code" value={code} />
        <input type="hidden" name="purpose" value={purpose} />
        <SubmitButton pending={checking}>{checking ? "Шалгаж байна…" : "Төлбөр шалгах"}</SubmitButton>
      </form>
      {simulate && (
        <form action={simAction} data-testid="simulate-payment-form">
          <input type="hidden" name="code" value={code} />
          <input type="hidden" name="purpose" value={purpose} />
          <button
            type="submit"
            disabled={simulating}
            className="w-full rounded-2xl border border-dashed border-line px-4 py-2 text-sm text-muted hover:bg-field disabled:opacity-60"
          >
            {simulating ? "…" : "Төлсөн гэж дуурайх (зөвхөн хөгжүүлэлтэд)"}
          </button>
        </form>
      )}
    </div>
  );
}

/** The customer cancels a paid order while it is being made; the deposit is not returned, and the page says so. */
export function CancelPaid({ code, deposit }: { code: string; deposit: number }) {
  const [state, action, pending] = useActionState<PaymentActionState, FormData>(cancelPaidAction, {});
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <button type="button" onClick={() => setConfirming(true)} className="min-h-11 text-[15px] text-muted underline" data-testid="cancel-paid-start">
        Захиалга цуцлах
      </button>
    );
  }
  return (
    <form action={action} className="space-y-3 rounded-3xl bg-danger-soft p-4" data-testid="cancel-paid-form">
      <input type="hidden" name="code" value={code} />
      <p className="text-sm text-danger">
        Тогооч хийж эхэлсэн тул урьдчилгаа <strong>{formatMnt(deposit)} буцаагдахгүй</strong>, тогоочид үлдэнэ. Цуцлах уу?
      </p>
      <FormError message={state.error} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className={buttonClass("danger")}>
          {pending ? "Цуцалж байна…" : "Тийм, цуцлах"}
        </button>
        <button type="button" onClick={() => setConfirming(false)} className={buttonClass("soft")}>
          Үгүй
        </button>
      </div>
    </form>
  );
}
