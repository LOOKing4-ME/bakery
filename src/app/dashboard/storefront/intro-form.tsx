"use client";

import { useActionState } from "react";
import { saveIntroAction, type SettingsState } from "@/modules/storefront/actions";
import { DISTRICTS, EVENT_TYPES } from "@/modules/storefront/labels";
import { FormError, SubmitButton } from "@/app/(public)/auth-ui";

const inputClass =
  "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-200";

export type IntroDefaults = { about: string; hours: string; district: string; eventTypes: string[] };

export function IntroForm({ defaults }: { defaults: IntroDefaults }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(saveIntroAction, {});
  return (
    <form action={action} className="space-y-4">
      <FormError message={state.error} />
      {state.saved && (
        <p role="status" data-testid="intro-saved" className="text-sm text-green-700">
          Хадгалагдлаа.
        </p>
      )}

      <div>
        <label htmlFor="about" className="mb-1 block text-sm font-medium">
          Бидний тухай
        </label>
        <textarea id="about" name="about" rows={5} maxLength={2000} defaultValue={defaults.about} className={inputClass} />
        <p className="mt-1 text-xs text-stone-500">Туршлага, онцлог, ямар тортоор мэргэшсэнээ бичээрэй (2000 тэмдэгт хүртэл).</p>
      </div>

      <div>
        <label htmlFor="hours" className="mb-1 block text-sm font-medium">
          Ажлын цаг
        </label>
        <input id="hours" name="hours" maxLength={200} defaultValue={defaults.hours} placeholder="Да–Ба 10:00–19:00" className={inputClass} />
      </div>

      <div>
        <label htmlFor="district" className="mb-1 block text-sm font-medium">
          Дүүрэг
        </label>
        <select id="district" name="district" defaultValue={defaults.district} className={inputClass}>
          <option value="">Сонгоогүй</option>
          {Object.entries(DISTRICTS).map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">Ямар арга хэмжээнд торт хийдэг вэ?</legend>
        <div className="flex flex-wrap gap-2">
          {Object.entries(EVENT_TYPES).map(([code, label]) => (
            <label
              key={code}
              className="flex cursor-pointer items-center gap-2 rounded-full border border-stone-300 bg-white px-3 py-1.5 text-sm has-[:checked]:border-amber-600 has-[:checked]:bg-amber-50"
            >
              <input type="checkbox" name="eventTypes" value={code} defaultChecked={defaults.eventTypes.includes(code)} className="accent-amber-700" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <SubmitButton pending={pending}>{pending ? "Хадгалж байна…" : "Хадгалах"}</SubmitButton>
    </form>
  );
}
