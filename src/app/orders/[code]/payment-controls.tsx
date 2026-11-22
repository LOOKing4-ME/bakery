"use client";

import { useActionState } from "react";
import { type PaymentActionState, checkPaymentAction, openInvoiceAction, simulatePaymentAction } from "@/modules/payments/actions";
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
