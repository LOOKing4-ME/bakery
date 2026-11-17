"use client";

import { useActionState } from "react";
import { registerAction, type RegisterState } from "@/modules/identity/actions";
import { Field, FormError, SubmitButton } from "../auth-ui";

export function RegisterForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState<RegisterState, FormData>(registerAction, { step: "details" });

  if (state.step === "details") {
    return (
      <form action={action} className="space-y-4">
        <input type="hidden" name="intent" value="details" />
        <FormError message={state.error} />
        <Field label="Нэр" name="name" autoComplete="name" defaultValue={state.values?.name} />
        <Field
          label="Утасны дугаар"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          defaultValue={state.values?.phone}
          hint="Баталгаажуулах код энэ дугаарт SMS-ээр ирнэ"
        />
        <Field
          label="Нууц үг"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          hint="Хамгийн багадаа 8 тэмдэгт"
        />
        <Field
          label="Имэйл (заавал биш)"
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={state.values?.email}
          optional
        />
        <SubmitButton pending={pending}>{pending ? "Илгээж байна…" : "Үргэлжлүүлэх"}</SubmitButton>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <form action={action} className="space-y-4">
        <input type="hidden" name="intent" value="verify" />
        <input type="hidden" name="phone" value={state.phone} />
        {next && <input type="hidden" name="next" value={next} />}
        <p className="text-sm text-stone-600">
          <span data-testid="otp-phone">{state.phone}</span> дугаарт илгээсэн 6 оронтой кодыг оруулж бүртгэлээ
          баталгаажуулна уу.
        </p>
        {state.notice && !state.error && (
          <p role="status" className="text-sm text-green-700">
            {state.notice}
          </p>
        )}
        <FormError message={state.error} />
        <Field
          label="Код"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          autoFocus
        />
        <SubmitButton pending={pending}>{pending ? "Шалгаж байна…" : "Баталгаажуулах"}</SubmitButton>
      </form>
      <form action={action}>
        <input type="hidden" name="intent" value="resend" />
        <input type="hidden" name="phone" value={state.phone} />
        <button type="submit" disabled={pending} className="text-sm text-stone-600 hover:text-stone-900">
          Код дахин илгээх
        </button>
      </form>
    </div>
  );
}
