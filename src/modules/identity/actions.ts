"use server";

import { redirect } from "next/navigation";
import { loginWithEmail } from "./login";
import { registerWithEmail } from "./register";
import { createSession, invalidateSession } from "./session";
import { deleteSessionCookie, readSessionToken, setSessionCookie } from "./session-cookie";
import { clientIp, safeNextPath } from "./request";

export type FormState = { error?: string; values?: Record<string, string> };

const MESSAGES = {
  INVALID_INPUT: "Мэдээллээ шалгана уу: имэйл зөв байх, нууц үг 8-128 тэмдэгт байх ёстой.",
  EMAIL_TAKEN: "Энэ имэйлээр бүртгэл аль хэдийн үүссэн байна. Нэвтэрнэ үү.",
  INVALID_CREDENTIALS: "Имэйл эсвэл нууц үг буруу байна.",
  RATE_LIMITED: "Хэт олон оролдлого хийлээ. 15 минутын дараа дахин оролдоно уу.",
} as const;

const field = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v : "";
};

/** Replaces any existing session (prevents session fixation) and sets the cookie. */
async function startSession(userId: string) {
  const previous = await readSessionToken();
  if (previous) await invalidateSession(previous);
  const { token, expiresAt } = await createSession(userId);
  await setSessionCookie(token, expiresAt);
}

export async function registerAction(_prev: FormState, form: FormData): Promise<FormState> {
  const input = { email: field(form, "email"), password: field(form, "password"), name: field(form, "name") };
  const result = await registerWithEmail(input);
  if (!result.ok) return { error: MESSAGES[result.error], values: { email: input.email, name: input.name } };
  await startSession(result.value.userId);
  redirect(safeNextPath(field(form, "next")));
}

export async function loginAction(_prev: FormState, form: FormData): Promise<FormState> {
  const input = { email: field(form, "email"), password: field(form, "password") };
  const result = await loginWithEmail(input, await clientIp());
  if (!result.ok) return { error: MESSAGES[result.error], values: { email: input.email } };
  await startSession(result.value.userId);
  redirect(safeNextPath(field(form, "next")));
}

export async function logoutAction(): Promise<void> {
  const token = await readSessionToken();
  if (token) await invalidateSession(token);
  await deleteSessionCookie();
  redirect("/");
}
