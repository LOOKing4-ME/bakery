"use client";

import { useActionState } from "react";
import { type PaymentActionState, openInvoiceAction } from "@/modules/payments/actions";
import { FormError, SubmitButton } from "@/app/(public)/auth-ui";

export function OpenInvoice({ code, purpose, label }: { code: string; purpose: "deposit" | "balance"; label: string }) {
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
