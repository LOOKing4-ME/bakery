"use client";

import { useActionState, useState } from "react";
import { formatMnt } from "@/lib/money";
import { type PaymentActionState, cancelPaidAction, checkPaymentAction, openInvoiceAction, simulatePaymentAction } from "@/modules/payments/actions";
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
            className="w-full rounded-lg border border-dashed border-stone-400 px-4 py-2 text-sm text-stone-600 hover:bg-stone-50 disabled:opacity-60"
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
      <button type="button" onClick={() => setConfirming(true)} className="text-sm text-stone-600 underline hover:text-red-700" data-testid="cancel-paid-start">
        Захиалга цуцлах
      </button>
    );
  }
  return (
    <form action={action} className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3" data-testid="cancel-paid-form">
      <input type="hidden" name="code" value={code} />
      <p className="text-sm text-red-900">
        Тогооч хийж эхэлсэн тул урьдчилгаа <strong>{formatMnt(deposit)} буцаагдахгүй</strong>, тогоочид үлдэнэ. Цуцлах уу?
      </p>
      <FormError message={state.error} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className="rounded-lg bg-red-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-60">
          {pending ? "Цуцалж байна…" : "Тийм, цуцлах"}
        </button>
        <button type="button" onClick={() => setConfirming(false)} className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm">
          Үгүй
        </button>
      </div>
    </form>
  );
}
