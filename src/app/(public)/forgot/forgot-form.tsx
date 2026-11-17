"use client";

import { useActionState } from "react";
import { forgotPasswordAction, type FormState } from "@/modules/identity/actions";
import { Field, FormError, SubmitButton } from "../auth-ui";

export function ForgotForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(forgotPasswordAction, {});
  if (state.done) {
    return (
      <p role="status" data-testid="forgot-done" className="rounded-lg bg-green-50 px-3 py-3 text-sm text-green-800">
        Хэрэв энэ имэйлээр бүртгэл байгаа бол нууц үг сэргээх холбоос илгээлээ. Имэйлээ шалгана уу (30 минут хүчинтэй).
      </p>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <FormError message={state.error} />
      <Field label="Имэйл" name="email" type="email" autoComplete="email" defaultValue={state.values?.email} />
      <SubmitButton pending={pending}>{pending ? "Илгээж байна…" : "Холбоос илгээх"}</SubmitButton>
    </form>
  );
}
