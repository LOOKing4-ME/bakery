"use client";

import { startTransition, useActionState, useState } from "react";
import { type DisputeFormState, openDisputeAction } from "@/modules/platform-admin/actions";
import { buttonClass } from "@/components/ui/styles";
import { FormError } from "@/app/(public)/auth-ui";

/** "Асуудал мэдэгдэх": within 48 hours of handover; holds the тогооч's payout until an admin decides. */
export function DisputeForm({ code }: { code: string }) {
  const [state, action, pending] = useActionState<DisputeFormState, FormData>(openDisputeAction, {});
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="min-h-11 text-[15px] text-muted underline" data-testid="dispute-start">
        Асуудал мэдэгдэх
      </button>
    );
  }
  return (
    <form
      action={action}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="space-y-3 rounded-3xl bg-danger-soft p-4"
      data-testid="dispute-form"
    >
      <input type="hidden" name="code" value={code} />
      <p className="text-sm text-danger">Захиалгад асуудал гарсан бол бичнэ үү. Админ шалгаж, шаардлагатай бол мөнгийг буцаана.</p>
      <label className="block text-sm">
        <span className="mb-1 block font-bold">Юу болсон бэ?</span>
        <textarea name="reason" rows={3} minLength={10} maxLength={1000} required defaultValue={state.reason} className="w-full min-h-12 rounded-2xl bg-field px-4 py-3 text-base" />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-bold">Зураг (3 хүртэл, заавал биш)</span>
        <input type="file" name="images" accept="image/jpeg,image/png,image/webp" multiple className="block w-full text-sm" />
      </label>
      <FormError message={state.error} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className={buttonClass("danger")}>
          {pending ? "Илгээж байна…" : "Илгээх"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className={buttonClass("soft")}>
          Болих
        </button>
      </div>
    </form>
  );
}
