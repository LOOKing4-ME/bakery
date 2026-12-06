"use client";

import { useActionState } from "react";
import { forgotPasswordAction, type ForgotState } from "@/modules/identity/actions";
import { Field, FormError, SubmitButton } from "../auth-ui";

export function ForgotForm() {
  const [state, action, pending] = useActionState<ForgotState, FormData>(forgotPasswordAction, { step: "phone" });

  if (state.step === "phone") {
    return (
      <form action={action} className="space-y-4">
        <input type="hidden" name="intent" value="send" />
        <FormError message={state.error} />
        <Field
          label="Утасны дугаар"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          defaultValue={state.phone}
          hint="Бүртгэлтэй дугаартаа код авна"
        />
        <SubmitButton pending={pending}>{pending ? "Илгээж байна…" : "Код авах"}</SubmitButton>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <form action={action} className="space-y-4">
        <input type="hidden" name="intent" value="reset" />
        <input type="hidden" name="phone" value={state.phone} />
        {state.notice && !state.error && (
          <p role="status" data-testid="forgot-sent" className="rounded-2xl bg-success-soft px-3 py-2 text-sm text-success">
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
        <Field
          label="Шинэ нууц үг"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          hint="Хамгийн багадаа 8 тэмдэгт. Шинэчилсний дараа бүх төхөөрөмжөөс гаргана."
        />
        <SubmitButton pending={pending}>{pending ? "Хадгалж байна…" : "Нууц үг шинэчлэх"}</SubmitButton>
      </form>
      <form action={action}>
        <input type="hidden" name="intent" value="send" />
        <input type="hidden" name="phone" value={state.phone} />
        <button type="submit" disabled={pending} className="min-h-11 w-full text-[15px] font-bold text-brand">
          Код дахин илгээх
        </button>
      </form>
    </div>
  );
}
