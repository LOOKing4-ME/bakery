"use client";

import { useActionState } from "react";
import { saveProfileAction, type ProfileState } from "@/modules/identity/actions";
import { FormError, SubmitButton } from "@/app/(public)/auth-ui";

const inputClass =
  "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-200";

export type ProfileDefaults = {
  address: string;
  legalType: string;
  registerNo: string;
  bank: string;
  accountHolder: string;
  accountLast4: string | null;
};

function Label({ text, htmlFor, hint, children }: { text: string; htmlFor: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1 block text-sm font-medium">
        {text}
      </label>
      {children}
      {hint && <p className="mt-1 text-xs text-stone-500">{hint}</p>}
    </div>
  );
}

export function ProfileForm({ defaults, banks }: { defaults: ProfileDefaults; banks: [string, string][] }) {
  const [state, action, pending] = useActionState<ProfileState, FormData>(saveProfileAction, {});
  const v = state.values ?? defaults;

  return (
    // React resets a form after its action runs, and a <select> does not pick up a changed
    // defaultValue; remounting per result makes every field show what was submitted.
    <form key={JSON.stringify(state)} action={action} className="space-y-5">
      <FormError message={state.error} />

      <Label text="Хаяг" htmlFor="address" hint="Захиалга авах эсвэл хүргэлт гаргах хаяг">
        <textarea id="address" name="address" required minLength={5} maxLength={300} rows={2} defaultValue={v.address} className={inputClass} />
      </Label>

      <fieldset className="space-y-3 rounded-lg border border-stone-200 p-4">
        <legend className="px-1 text-sm font-semibold">Хуулийн мэдээлэл</legend>
        <Label text="Хэлбэр" htmlFor="legalType">
          <select id="legalType" name="legalType" required defaultValue={v.legalType} className={inputClass}>
            <option value="" disabled>
              Сонгоно уу
            </option>
            <option value="individual">Хувь хүн</option>
            <option value="llc">ХХК</option>
          </select>
        </Label>
        <Label text="Регистрийн дугаар" htmlFor="registerNo" hint="Хувь хүн: УБ12345678 · ХХК: 1234567">
          <input id="registerNo" name="registerNo" required defaultValue={v.registerNo} className={inputClass} />
        </Label>
      </fieldset>

      <fieldset className="space-y-3 rounded-lg border border-stone-200 p-4">
        <legend className="px-1 text-sm font-semibold">Орлого хүлээн авах данс</legend>
        <Label text="Банк" htmlFor="bank">
          <select id="bank" name="bank" required defaultValue={v.bank} className={inputClass}>
            <option value="" disabled>
              Сонгоно уу
            </option>
            {banks.map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </Label>
        <Label
          text="Дансны дугаар"
          htmlFor="accountNumber"
          hint={
            defaults.accountLast4
              ? "Солихгүй бол хоосон үлдээнэ. Данс солиход админ дахин шалгана."
              : "8-16 оронтой дансны дугаар эсвэл MN-ээр эхэлсэн IBAN"
          }
        >
          <input
            id="accountNumber"
            name="accountNumber"
            inputMode="numeric"
            autoComplete="off"
            required={!defaults.accountLast4}
            placeholder={defaults.accountLast4 ? `•••• ${defaults.accountLast4}` : undefined}
            className={inputClass}
          />
        </Label>
        <Label text="Данс эзэмшигчийн нэр" htmlFor="accountHolder" hint="Регистрийн дугаартай таарах ёстой (хувь хүн эсвэл компани)">
          <input id="accountHolder" name="accountHolder" required maxLength={120} defaultValue={v.accountHolder} className={inputClass} />
        </Label>
      </fieldset>

      <SubmitButton pending={pending}>{pending ? "Хадгалж байна…" : "Хадгалах"}</SubmitButton>
    </form>
  );
}
