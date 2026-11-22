"use client";

import { startTransition, useActionState, useState } from "react";
import { type DisputeFormState, openDisputeAction } from "@/modules/platform-admin/actions";
import { FormError } from "@/app/(public)/auth-ui";

/** "Асуудал мэдэгдэх": within 48 hours of handover; holds the тогооч's payout until an admin decides. */
export function DisputeForm({ code }: { code: string }) {
  const [state, action, pending] = useActionState<DisputeFormState, FormData>(openDisputeAction, {});
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-sm text-stone-600 underline hover:text-red-700" data-testid="dispute-start">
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
      className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3"
      data-testid="dispute-form"
    >
      <input type="hidden" name="code" value={code} />
      <p className="text-sm text-red-900">Захиалгад асуудал гарсан бол бичнэ үү. Админ шалгаж, шаардлагатай бол мөнгийг буцаана.</p>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Юу болсон бэ?</span>
        <textarea name="reason" rows={3} minLength={10} maxLength={1000} required defaultValue={state.reason} className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2" />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Зураг (3 хүртэл, заавал биш)</span>
        <input type="file" name="images" accept="image/jpeg,image/png,image/webp" multiple className="block w-full text-sm" />
      </label>
      <FormError message={state.error} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className="rounded-lg bg-red-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-60">
          {pending ? "Илгээж байна…" : "Илгээх"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm">
          Болих
        </button>
      </div>
    </form>
  );
}
