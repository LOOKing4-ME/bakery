"use client";

import { useActionState } from "react";
import { loginAction, type LoginState } from "@/modules/identity/actions";
import { Field, FormError, SubmitButton } from "../auth-ui";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {});
  return (
    <form action={action} className="space-y-4">
      {next && <input type="hidden" name="next" value={next} />}
      <FormError message={state.error} />
      <Field
        label="Утас эсвэл имэйл"
        name="identifier"
        autoComplete="username"
        defaultValue={state.identifier}
        hint="Жишээ нь 8811 2233 эсвэл name@example.mn"
      />
      <Field label="Нууц үг" name="password" type="password" autoComplete="current-password" />
      <SubmitButton pending={pending}>{pending ? "Нэвтэрч байна…" : "Нэвтрэх"}</SubmitButton>
    </form>
  );
}
