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
      <p className="text-xs text-muted">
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
        className="w-full inline-flex min-h-12 items-center justify-center rounded-full bg-brand px-5 py-2 text-center font-extrabold text-on-brand hover:bg-brand-deep"
        data-testid="hand-over-start"
      >
        Хүлээлгэж өгсөн
      </button>
    );
  }
  return (
    <form action={action} className="space-y-3 rounded-3xl bg-warn-soft p-4" data-testid="hand-over-form">
      <input type="hidden" name="code" value={code} />
      <p className="text-sm text-warn">Захиалагчид хүлээлгэж өгсөн үү? Буцаах боломжгүй. Мөнгө 48 цагийн дараа танд шилжинэ.</p>
      <FormError message={state.error} />
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex min-h-12 items-center justify-center rounded-full bg-brand px-5 py-2 text-center font-extrabold text-on-brand hover:bg-brand-deep disabled:opacity-60"
        >
          {pending ? "Илгээж байна…" : "Тийм, хүлээлгэж өгсөн"}
        </button>
        <button type="button" onClick={() => setConfirming(false)} className="inline-flex min-h-11 items-center justify-center rounded-full bg-tint px-5 font-bold text-brand">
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
      <button type="button" onClick={() => setOpen(true)} className="min-h-11 text-[15px] text-muted underline" data-testid="baker-cancel-start">
        Захиалга цуцлах
      </button>
    );
  }
  return (
    <form action={action} className="space-y-3 rounded-3xl bg-danger-soft p-4" data-testid="baker-cancel-form">
      <input type="hidden" name="code" value={code} />
      <p className="text-sm text-danger">Цуцалбал захиалагчийн төлсөн {formatMnt(paid)} бүгд буцаагдана. Буцаах боломжгүй.</p>
      <label className="block text-[15px]">
        <span className="mb-1.5 block font-extrabold">Шалтгаан (захиалагчид очно)</span>
        <textarea name="reason" rows={2} minLength={5} maxLength={500} required className="w-full min-h-12 rounded-2xl bg-field px-4 py-3 text-base" />
      </label>
      <FormError message={state.error} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className="inline-flex min-h-11 items-center justify-center rounded-full bg-danger px-5 font-extrabold text-on-brand disabled:opacity-60">
          {pending ? "Цуцалж байна…" : `Цуцалж, ${formatMnt(paid)} буцаах`}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="inline-flex min-h-11 items-center justify-center rounded-full bg-tint px-5 font-bold text-brand">
          Үгүй
        </button>
      </div>
    </form>
  );
}
