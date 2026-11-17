"use client";

import { useActionState } from "react";
import { registerAction, type FormState } from "@/modules/identity/actions";
import { Field, FormError, SubmitButton } from "../auth-ui";

export function RegisterForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(registerAction, {});
  return (
    <form action={action} className="space-y-4">
      {next && <input type="hidden" name="next" value={next} />}
      <FormError message={state.error} />
      <Field label="Нэр" name="name" autoComplete="name" defaultValue={state.values?.name} />
      <Field label="Имэйл" name="email" type="email" autoComplete="email" defaultValue={state.values?.email} />
      <Field
        label="Нууц үг"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        hint="Хамгийн багадаа 8 тэмдэгт"
      />
      <SubmitButton pending={pending}>{pending ? "Бүртгэж байна…" : "Бүртгүүлэх"}</SubmitButton>
    </form>
  );
}
