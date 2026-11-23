"use client";

import { inputClass } from "@/components/ui/styles";
import { useActionState } from "react";
import { saveIntroAction, type SettingsState } from "@/modules/storefront/actions";
import { DISTRICTS, EVENT_TYPES } from "@/modules/storefront/labels";
import { FormError, SubmitButton } from "@/app/(public)/auth-ui";

export type IntroDefaults = { about: string; hours: string; district: string; eventTypes: string[] };

export function IntroForm({ defaults }: { defaults: IntroDefaults }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(saveIntroAction, {});
  return (
    <form action={action} className="space-y-4">
      <FormError message={state.error} />
      {state.saved && (
        <p role="status" data-testid="intro-saved" className="text-sm text-success">
          Хадгалагдлаа.
        </p>
      )}

      <div>
        <label htmlFor="about" className="mb-1.5 block text-[15px] font-extrabold">
          Бидний тухай
        </label>
        <textarea id="about" name="about" rows={5} maxLength={2000} defaultValue={defaults.about} className={inputClass} />
        <p className="mt-1 text-xs text-muted">Туршлага, онцлог, ямар тортоор мэргэшсэнээ бичээрэй (2000 тэмдэгт хүртэл).</p>
      </div>

      <div>
        <label htmlFor="hours" className="mb-1.5 block text-[15px] font-extrabold">
          Ажлын цаг
        </label>
        <input id="hours" name="hours" maxLength={200} defaultValue={defaults.hours} placeholder="Да–Ба 10:00–19:00" className={inputClass} />
      </div>

      <div>
        <label htmlFor="district" className="mb-1.5 block text-[15px] font-extrabold">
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
        <legend className="mb-2 text-sm font-bold">Ямар арга хэмжээнд торт хийдэг вэ?</legend>
        <div className="flex flex-wrap gap-2">
          {Object.entries(EVENT_TYPES).map(([code, label]) => (
            <label
              key={code}
              className="flex cursor-pointer items-center gap-2 min-h-11 rounded-full border-2 border-line bg-surface px-3.5 py-1.5 text-[15px] has-checked:border-brand has-checked:bg-field"
            >
              <input type="checkbox" name="eventTypes" value={code} defaultChecked={defaults.eventTypes.includes(code)} className="accent-brand" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <SubmitButton pending={pending}>{pending ? "Хадгалж байна…" : "Хадгалах"}</SubmitButton>
    </form>
  );
}
