"use client";

import { useActionState } from "react";
import { resetPasswordAction, type FormState } from "@/modules/identity/actions";
import { Field, FormError, SubmitButton } from "../auth-ui";

export function ResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(resetPasswordAction, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <FormError message={state.error} />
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
  );
}
