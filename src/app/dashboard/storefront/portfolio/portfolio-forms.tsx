"use client";

import { inputClass } from "@/components/ui/styles";
import { useActionState } from "react";
import { addPortfolioAction, updatePortfolioAction, type SettingsState } from "@/modules/storefront/actions";
import { EVENT_TYPES } from "@/modules/storefront/labels";
import { FormError } from "@/app/(public)/auth-ui";

type Meta = { eventType: string; caption: string; sizeLabel: string; approxPrice: string };

function MetaFields({ v, idPrefix }: { v: Meta; idPrefix: string }) {
  return (
    <div className="grid gap-3">
      <label className="block text-[15px]">
        <span className="mb-1.5 block font-extrabold">Арга хэмжээ</span>
        <select name="eventType" required defaultValue={v.eventType} className={inputClass} id={`${idPrefix}-event`}>
          <option value="" disabled>
            Сонгоно уу
          </option>
          {Object.entries(EVENT_TYPES).map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-[15px]">
        <span className="mb-1.5 block font-extrabold">Тайлбар</span>
        <input name="caption" maxLength={200} defaultValue={v.caption} className={inputClass} />
      </label>
      <label className="block text-[15px]">
        <span className="mb-1.5 block font-extrabold">Хэмжээ (заавал биш)</span>
        <input name="sizeLabel" maxLength={60} defaultValue={v.sizeLabel} placeholder="ж: 3 давхар, 4 кг" className={inputClass} />
      </label>
      <label className="block text-[15px]">
        <span className="mb-1.5 block font-extrabold">Ойролцоо үнэ ₮ (заавал биш)</span>
        <input name="approxPrice" type="number" min={0} step={1} defaultValue={v.approxPrice} className={inputClass} />
      </label>
    </div>
  );
}

export function AddPortfolioForm({ full }: { full: boolean }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(addPortfolioAction, {});
  if (full) return <p className="text-sm text-muted">30 зурагт хүрсэн. Шинийг нэмэхийн өмнө хуучнаас устгана уу.</p>;
  return (
    // Remount after each successful upload so the file input and fields start empty again.
    <form key={state.at ?? 0} action={action} className="space-y-3" aria-label="Зураг нэмэх">
      <label className="block text-[15px]">
        <span className="mb-1.5 block font-extrabold">Зураг</span>
        <input
          type="file"
          name="image"
          required
          accept="image/jpeg,image/png,image/webp"
          className="max-w-full text-sm file:mr-2 file:rounded-full file:border-0 file:bg-tint file:min-h-11 file:px-4 file:font-bold file:text-brand"
        />
      </label>
      <MetaFields v={{ eventType: "", caption: "", sizeLabel: "", approxPrice: "" }} idPrefix="new" />
      <FormError message={state.error} />
      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-12 items-center justify-center rounded-full bg-brand px-5 py-2 text-center font-extrabold text-on-brand hover:bg-brand-deep disabled:opacity-60"
      >
        {pending ? "Илгээж байна…" : "Зураг нэмэх"}
      </button>
    </form>
  );
}

export function EditPortfolioForm({ id, meta }: { id: string; meta: Meta }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(updatePortfolioAction, {});
  return (
    <form action={action} className="space-y-2" aria-label="Зургийн мэдээлэл">
      <input type="hidden" name="id" value={id} />
      <MetaFields v={meta} idPrefix={id} />
      <FormError message={state.error} />
      <div className="flex items-center gap-2">
        <button type="submit" disabled={pending} className="inline-flex min-h-11 items-center justify-center rounded-full bg-tint px-4 py-2 text-center font-bold text-brand">
          Хадгалах
        </button>
        {state.saved && !pending && (
          <span role="status" data-testid="saved" className="text-sm text-success">
            ✓ Хадгалагдлаа
          </span>
        )}
      </div>
    </form>
  );
}
