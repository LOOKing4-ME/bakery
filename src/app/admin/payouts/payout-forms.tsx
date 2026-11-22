"use client";

import { useActionState } from "react";
import { type PaymentActionState, type RevealState, recordPayoutAction, revealAccountAction } from "@/modules/payments/actions";
import { FormError } from "@/app/(public)/auth-ui";

/** The full account number appears only after this click, only in this page's state (the click is audit-logged). */
export function RevealAccount({ bakeryId }: { bakeryId: string }) {
  const [state, action, pending] = useActionState<RevealState, FormData>(revealAccountAction, {});
  if (state.account) {
    return (
      <p className="rounded bg-stone-100 px-2 py-1 font-mono text-sm" data-testid="revealed-account">
        {state.account.bank} · {state.account.accountNumber} · {state.account.holderName}
      </p>
    );
  }
  return (
    <form action={action}>
      <input type="hidden" name="bakeryId" value={bakeryId} />
      <FormError message={state.error} />
      <button type="submit" disabled={pending} className="text-sm text-amber-800 underline disabled:opacity-60" data-testid="reveal-account">
        {pending ? "…" : "Дансыг харах"}
      </button>
    </form>
  );
}

export function RecordPayoutForm({ bakeryId, payable }: { bakeryId: string; payable: number }) {
  const [state, action, pending] = useActionState<PaymentActionState, FormData>(recordPayoutAction, {});
  return (
    <form action={action} className="mt-3 space-y-2" data-testid="record-payout-form">
      <input type="hidden" name="bakeryId" value={bakeryId} />
      <div className="grid grid-cols-2 gap-2">
        <label className="text-sm">
          <span className="mb-1 block font-medium">Дүн (₮)</span>
          <input name="amount" inputMode="numeric" required defaultValue={String(payable)} className="w-full rounded-lg border border-stone-300 px-3 py-2" />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Гүйлгээний дугаар</span>
          <input name="bankRef" required minLength={3} maxLength={64} className="w-full rounded-lg border border-stone-300 px-3 py-2" />
        </label>
      </div>
      <FormError message={state.error} />
      <button type="submit" disabled={pending} className="w-full rounded-lg bg-amber-700 px-4 py-2 text-sm font-medium text-white hover:bg-amber-800 disabled:opacity-60">
        {pending ? "Бүртгэж байна…" : "Шилжүүлснийг бүртгэх"}
      </button>
    </form>
  );
}
