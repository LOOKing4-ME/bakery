"use client";

import { useActionState, useState } from "react";
import { type AdminFormState, recordManualRefundAction, resolveDisputeAction, retryRefundAction } from "@/modules/platform-admin/actions";

function Feedback({ state }: { state: AdminFormState }) {
  if (state.error) return <p role="alert" className="text-xs text-red-700">{state.error}</p>;
  if (state.notice) return <p className="text-xs text-green-700">{state.notice}</p>;
  return null;
}

const input = "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm";

/** Full (QPay), partial (by hand) or reject, with the admin's reason shown to both sides. */
export function ResolveDisputeForm({ disputeId, paid }: { disputeId: string; paid: number }) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(resolveDisputeAction, {});
  const [outcome, setOutcome] = useState("full");
  return (
    <form action={action} className="space-y-3" data-testid="resolve-form">
      <input type="hidden" name="disputeId" value={disputeId} />
      <fieldset className="space-y-1 text-sm">
        {[
          ["full", "Бүтэн буцаах (QPay-ээр)"],
          ["partial", "Хэсэгчлэн буцаах (банкаар гараар)"],
          ["reject", "Татгалзах — мөнгө тогоочид"],
        ].map(([v, label]) => (
          <label key={v} className="flex items-center gap-2">
            <input type="radio" name="outcome" value={v} checked={outcome === v} onChange={() => setOutcome(v)} />
            {label}
          </label>
        ))}
      </fieldset>
      {outcome === "partial" && (
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Буцаах дүн (₮, {paid.toLocaleString("en-US")}-аас ихгүй)</span>
          <input name="amount" inputMode="numeric" required className={input} />
        </label>
      )}
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Шалтгаан (хоёр талд очно)</span>
        <textarea name="reason" rows={2} minLength={5} maxLength={500} required className={input} />
      </label>
      <Feedback state={state} />
      <button type="submit" disabled={pending} className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-medium text-white hover:bg-amber-800 disabled:opacity-60">
        {pending ? "Хадгалж байна…" : "Шийдвэр гаргах"}
      </button>
    </form>
  );
}

export function RetryRefund({ refundId }: { refundId: string }) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(retryRefundAction, {});
  return (
    <form action={action}>
      <input type="hidden" name="refundId" value={refundId} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium hover:bg-stone-100 disabled:opacity-60"
        data-testid="retry-refund"
      >
        {pending ? "…" : "QPay-ээр дахин оролдох"}
      </button>
      <Feedback state={state} />
    </form>
  );
}

export function ManualRefund({ refundId }: { refundId: string }) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(recordManualRefundAction, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-2" data-testid="manual-refund-form">
      <input type="hidden" name="refundId" value={refundId} />
      <label className="text-xs">
        <span className="mb-1 block font-medium">Гүйлгээний дугаар</span>
        <input name="bankRef" required minLength={3} maxLength={64} className="w-40 rounded-lg border border-stone-300 px-2 py-1.5 text-sm" />
      </label>
      <button type="submit" disabled={pending} className="rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-800 disabled:opacity-60">
        {pending ? "…" : "Гараар буцаасан"}
      </button>
      <Feedback state={state} />
    </form>
  );
}
