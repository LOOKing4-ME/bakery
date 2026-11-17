"use client";

import { useActionState } from "react";
import { loginAction, type FormState } from "@/modules/identity/actions";
import { Field, FormError, SubmitButton } from "../auth-ui";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(loginAction, {});
  return (
    <form action={action} className="space-y-4">
      {next && <input type="hidden" name="next" value={next} />}
      <FormError message={state.error} />
      <Field label="Имэйл" name="email" type="email" autoComplete="email" defaultValue={state.values?.email} />
      <Field label="Нууц үг" name="password" type="password" autoComplete="current-password" />
      <SubmitButton pending={pending}>{pending ? "Нэвтэрч байна…" : "Нэвтрэх"}</SubmitButton>
    </form>
  );
}
