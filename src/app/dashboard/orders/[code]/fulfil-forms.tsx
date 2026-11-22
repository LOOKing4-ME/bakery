"use client";

import { useActionState, useState } from "react";
import { formatMnt } from "@/lib/money";
import { type PaymentActionState, bakerCancelAction, handOverAction, markReadyAction } from "@/modules/payments/actions";
import { FormError, SubmitButton } from "@/app/(public)/auth-ui";

/** "Бэлэн болсон": the customer is then asked for the balance (or, with none left, it is ready). */
export function MarkReadyForm({ code, balance }: { code: string; balance: number }) {
  const [state, action, pending] = useActionState<PaymentActionState, FormData>(markReadyAction, {});
  return (
    <form action={action} className="space-y-2" data-testid="mark-ready-form">
      <input type="hidden" name="code" value={code} />
      <FormError message={state.error} />
      <SubmitButton pending={pending}>{pending ? "Илгээж байна…" : "Бэлэн болсон"}</SubmitButton>
      <p className="text-xs text-stone-600">
        {balance > 0
          ? `Захиалагчид үлдэгдэл ${formatMnt(balance)}-ийг онлайнаар төлөх мэдэгдэл очно. Төлсний дараа хүлээлгэж өгнө.`
          : "Бүтэн төлөгдсөн тул шууд хүлээлгэж өгөх боломжтой болно."}
      </p>
    </form>
  );
}

/** "Хүлээлгэж өгсөн", after a confirmation step: it cannot be undone and starts the 48-hour payout hold. */
export function HandOverForm({ code }: { code: string }) {
  const [state, action, pending] = useActionState<PaymentActionState, FormData>(handOverAction, {});
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="w-full rounded-lg bg-amber-700 px-4 py-2.5 font-medium text-white hover:bg-amber-800"
        data-testid="hand-over-start"
      >
        Хүлээлгэж өгсөн
      </button>
    );
  }
  return (
    <form action={action} className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3" data-testid="hand-over-form">
      <input type="hidden" name="code" value={code} />
      <p className="text-sm text-amber-950">Захиалагчид хүлээлгэж өгсөн үү? Буцаах боломжгүй. Мөнгө 48 цагийн дараа танд шилжинэ.</p>
      <FormError message={state.error} />
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-amber-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-800 disabled:opacity-60"
        >
          {pending ? "Илгээж байна…" : "Тийм, хүлээлгэж өгсөн"}
        </button>
        <button type="button" onClick={() => setConfirming(false)} className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm">
          Үгүй
        </button>
      </div>
    </form>
  );
}

/** The тогооч cancels a paid order: a reason, and a clear warning that the customer gets everything back. */
export function BakerCancelForm({ code, paid }: { code: string; paid: number }) {
  const [state, action, pending] = useActionState<PaymentActionState, FormData>(bakerCancelAction, {});
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-sm text-stone-600 underline hover:text-red-700" data-testid="baker-cancel-start">
        Захиалга цуцлах
      </button>
    );
  }
  return (
    <form action={action} className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3" data-testid="baker-cancel-form">
      <input type="hidden" name="code" value={code} />
      <p className="text-sm text-red-900">Цуцалбал захиалагчийн төлсөн {formatMnt(paid)} бүгд буцаагдана. Буцаах боломжгүй.</p>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Шалтгаан (захиалагчид очно)</span>
        <textarea name="reason" rows={2} minLength={5} maxLength={500} required className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2" />
      </label>
      <FormError message={state.error} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className="rounded-lg bg-red-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-60">
          {pending ? "Цуцалж байна…" : `Цуцалж, ${formatMnt(paid)} буцаах`}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm">
          Үгүй
        </button>
      </div>
    </form>
  );
}
