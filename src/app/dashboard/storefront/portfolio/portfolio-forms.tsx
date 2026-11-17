"use client";

import { useActionState } from "react";
import { addPortfolioAction, updatePortfolioAction, type SettingsState } from "@/modules/storefront/actions";
import { EVENT_TYPES } from "@/modules/storefront/labels";
import { FormError } from "@/app/(public)/auth-ui";

const input =
  "w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-200";

type Meta = { eventType: string; caption: string; sizeLabel: string; approxPrice: string };

function MetaFields({ v, idPrefix }: { v: Meta; idPrefix: string }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Арга хэмжээ</span>
        <select name="eventType" required defaultValue={v.eventType} className={input} id={`${idPrefix}-event`}>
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
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Тайлбар</span>
        <input name="caption" maxLength={200} defaultValue={v.caption} className={input} />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Хэмжээ (заавал биш)</span>
        <input name="sizeLabel" maxLength={60} defaultValue={v.sizeLabel} placeholder="ж: 3 давхар, 4 кг" className={input} />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Ойролцоо үнэ ₮ (заавал биш)</span>
        <input name="approxPrice" type="number" min={0} step={1} defaultValue={v.approxPrice} className={input} />
      </label>
    </div>
  );
}

export function AddPortfolioForm({ full }: { full: boolean }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(addPortfolioAction, {});
  if (full) return <p className="text-sm text-stone-600">30 зурагт хүрсэн. Шинийг нэмэхийн өмнө хуучнаас устгана уу.</p>;
  return (
    // Remount after each successful upload so the file input and fields start empty again.
    <form key={state.at ?? 0} action={action} className="space-y-3" aria-label="Зураг нэмэх">
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Зураг</span>
        <input
          type="file"
          name="image"
          required
          accept="image/jpeg,image/png,image/webp"
          className="max-w-full text-sm file:mr-2 file:rounded-lg file:border-0 file:bg-stone-200 file:px-3 file:py-1.5"
        />
      </label>
      <MetaFields v={{ eventType: "", caption: "", sizeLabel: "", approxPrice: "" }} idPrefix="new" />
      <FormError message={state.error} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-medium text-white hover:bg-amber-800 disabled:opacity-60"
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
        <button type="submit" disabled={pending} className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-100">
          Хадгалах
        </button>
        {state.saved && !pending && (
          <span role="status" data-testid="saved" className="text-sm text-green-700">
            ✓ Хадгалагдлаа
          </span>
        )}
      </div>
    </form>
  );
}
