"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { removeAvatar, setAvatar } from "./avatar";
import { openBakery } from "./bakery";
import { saveBakeryProfile } from "./bakery-profile";
import { requireRole, requireUser } from "./guards";
import { loginWithPassword } from "./login";
import { requestPasswordReset, resetPassword } from "./password-reset";
import { completeRegistration, resendRegistrationCode, startRegistration } from "./register";
import { createSession, invalidateSession } from "./session";
import { deleteSessionCookie, readSessionToken, setSessionCookie } from "./session-cookie";
import { clientIp, safeNextPath } from "./request";

const MESSAGES = {
  INVALID_INPUT: "Мэдээллээ шалгана уу: нэр хоосон биш, нууц үг 8-128 тэмдэгт, имэйл (бөглөсөн бол) зөв байх ёстой.",
  INVALID_PHONE: "Утасны дугаар буруу байна. 8 оронтой Монгол дугаар оруулна уу.",
  PHONE_TAKEN: "Энэ утасны дугаараар бүртгэл аль хэдийн үүссэн байна. Нэвтэрнэ үү.",
  EMAIL_TAKEN: "Энэ имэйлээр бүртгэл аль хэдийн үүссэн байна.",
  INVALID_CREDENTIALS: "Утас/имэйл эсвэл нууц үг буруу байна.",
  RATE_LIMITED: "Хэт олон оролдлого хийлээ. Түр хүлээгээд дахин оролдоно уу.",
  TOO_SOON: "Код саяхан илгээсэн. 1 минутын дараа дахин илгээж болно.",
  INVALID_CODE: "Код буруу эсвэл хугацаа нь дууссан байна.",
  NOT_PENDING: "Бүртгэлийн хугацаа дууссан. Мэдээллээ дахин оруулна уу.",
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

// ---------- Registration: details → SMS code ----------

export type RegisterState = {
  step: "details" | "code";
  phone?: string;
  values?: { name: string; phone: string; email: string };
  error?: string;
  notice?: string;
};

export async function registerAction(prev: RegisterState, form: FormData): Promise<RegisterState> {
  const ip = await clientIp();
  const intent = field(form, "intent");

  if (intent === "details") {
    const values = { name: field(form, "name"), phone: field(form, "phone"), email: field(form, "email") };
    const result = await startRegistration({ ...values, password: field(form, "password") }, ip);
    if (!result.ok) return { step: "details", values, error: MESSAGES[result.error] };
    return { step: "code", phone: result.value.phone, values, notice: "Баталгаажуулах код илгээлээ." };
  }

  const phone = field(form, "phone");
  if (intent === "resend") {
    const result = await resendRegistrationCode({ phone }, ip);
    if (!result.ok) {
      if (result.error === "NOT_PENDING") return { step: "details", values: prev.values, error: MESSAGES.NOT_PENDING };
      return { ...prev, error: MESSAGES[result.error], notice: undefined };
    }
    return { ...prev, error: undefined, notice: "Шинэ код илгээлээ." };
  }

  const result = await completeRegistration({ phone, code: field(form, "code") }, ip);
  if (!result.ok) {
    if (result.error === "PHONE_TAKEN" || result.error === "EMAIL_TAKEN") {
      return { step: "details", values: prev.values, error: MESSAGES[result.error] };
    }
    return { ...prev, error: MESSAGES[result.error], notice: undefined };
  }
  await startSession(result.value.userId);
  redirect(safeNextPath(field(form, "next")));
}

// ---------- Login: phone or email + password ----------

export type LoginState = { error?: string; identifier?: string };

export async function loginAction(_prev: LoginState, form: FormData): Promise<LoginState> {
  const identifier = field(form, "identifier");
  const result = await loginWithPassword({ identifier, password: field(form, "password") }, await clientIp());
  if (!result.ok) {
    return { identifier, error: result.error === "INVALID_INPUT" ? MESSAGES.INVALID_CREDENTIALS : MESSAGES[result.error] };
  }
  await startSession(result.value.userId);
  const next = safeNextPath(field(form, "next"));
  // Admins always land on their dashboard (the bottom bar's Профайл also sends people here), unless an admin page asked.
  redirect(result.value.isAdmin && !next.startsWith("/admin") ? "/admin" : next);
}

// ---------- Password reset: phone → SMS code + new password ----------

export type ForgotState = { step: "phone" | "code"; phone?: string; error?: string; notice?: string };

export async function forgotPasswordAction(prev: ForgotState, form: FormData): Promise<ForgotState> {
  const ip = await clientIp();
  const phone = field(form, "phone");

  if (field(form, "intent") === "send") {
    const result = await requestPasswordReset({ phone }, ip);
    if (!result.ok) return { ...prev, step: prev.step, phone: prev.phone ?? phone, error: MESSAGES[result.error], notice: undefined };
    return {
      step: "code",
      phone: result.value.phone,
      notice: "Хэрэв энэ дугаараар бүртгэл байгаа бол код илгээлээ.",
    };
  }

  const result = await resetPassword({ phone, code: field(form, "code"), password: field(form, "password") }, ip);
  if (!result.ok) {
    const error = result.error === "INVALID_INPUT" ? "Нууц үг 8-128 тэмдэгт байх ёстой." : MESSAGES[result.error];
    return { ...prev, error, notice: undefined };
  }
  // Every session was ended, including any on this device.
  await deleteSessionCookie();
  redirect("/login?reset=1");
}

export async function logoutAction(): Promise<void> {
  const token = await readSessionToken();
  if (token) await invalidateSession(token);
  await deleteSessionCookie();
  redirect("/");
}

// ---------- Profile photo ----------

export type AvatarState = { error?: string; at?: number };

const AVATAR_MESSAGES = {
  EMPTY: "Зураг сонгоно уу.",
  TOO_LARGE: "Зураг 5 MB-аас ихгүй байх ёстой.",
  NOT_AN_IMAGE: "Зөвхөн JPG, PNG эсвэл WebP зураг оруулна уу.",
  UNREADABLE: "Зургийг уншиж чадсангүй. Өөр файл оролдоно уу.",
} as const;

export async function setAvatarAction(_prev: AvatarState, form: FormData): Promise<AvatarState> {
  const user = await requireUser();
  const file = form.get("image");
  const r = await setAvatar(user.id, file instanceof File ? new Uint8Array(await file.arrayBuffer()) : new Uint8Array());
  revalidatePath("/profile");
  return r.ok ? {} : { error: AVATAR_MESSAGES[r.error], at: Date.now() };
}

export async function removeAvatarAction(): Promise<void> {
  const user = await requireUser();
  await removeAvatar(user.id);
  revalidatePath("/profile");
}

// ---------- Open a bakery (step 1) ----------

export type OpenBakeryState = { error?: string; values?: { name: string; slug: string; phone: string; delivers: string; customCakes: string } };

const BAKERY_MESSAGES = {
  INVALID_INPUT: "Бэйкерийн нэрийг оруулна уу (80 тэмдэгтээс ихгүй).",
  INVALID_PHONE: MESSAGES.INVALID_PHONE,
  INVALID_SLUG: "Хаяг 3-40 тэмдэгт, зөвхөн латин жижиг үсэг, тоо, зураас (-) байна.",
  SLUG_RESERVED: "Энэ хаягийг ашиглах боломжгүй. Өөр хаяг сонгоно уу.",
  SLUG_TAKEN: "Энэ хаягийг өөр бэйкери ашиглаж байна.",
  ALREADY_OWNER: "Та аль хэдийн бэйкери нээсэн байна.",
} as const;

export async function openBakeryAction(_prev: OpenBakeryState, form: FormData): Promise<OpenBakeryState> {
  const user = await requireUser();
  const values = { name: field(form, "name"), slug: field(form, "slug"), phone: field(form, "phone"), delivers: field(form, "delivers"), customCakes: field(form, "customCakes") };
  if (values.delivers !== "yes" && values.delivers !== "no") return { values, error: "Хүргэлттэй эсэхээ сонгоно уу." };
  if (values.customCakes !== "yes" && values.customCakes !== "no") return { values, error: "Захиалгат торт хийдэг эсэхээ сонгоно уу." };
  const result = await openBakery(user.id, values);
  if (!result.ok) {
    if (result.error === "ALREADY_OWNER") redirect("/dashboard");
    return { values, error: BAKERY_MESSAGES[result.error] };
  }
  redirect("/dashboard");
}

// ---------- Bakery profile (step 2) ----------

export type ProfileState = {
  error?: string;
  // Echoed back on error so the form keeps what was typed; the account number never is.
  values?: { address: string; legalType: string; registerNo: string; bank: string; accountHolder: string };
};

const PROFILE_MESSAGES = {
  NO_BAKERY: "Эхлээд бэйкери нээнэ үү.",
  INVALID_INPUT: "Бүх талбарыг бөглөнө үү (хаяг дор хаяж 5 тэмдэгт).",
  INVALID_REGISTER_NO: "Регистрийн дугаар буруу байна: хувь хүн бол 2 үсэг + 8 тоо (УБ12345678), ХХК бол 7 тоо.",
  INVALID_ACCOUNT: "Дансны дугаар буруу байна: 8-16 оронтой дансны дугаар эсвэл MN-ээр эхэлсэн IBAN оруулна уу.",
  ACCOUNT_REQUIRED: "Дансны дугаараа оруулна уу.",
} as const;

export async function saveProfileAction(_prev: ProfileState, form: FormData): Promise<ProfileState> {
  const user = await requireRole("baker");
  const values = {
    address: field(form, "address"),
    legalType: field(form, "legalType"),
    registerNo: field(form, "registerNo"),
    bank: field(form, "bank"),
    accountHolder: field(form, "accountHolder"),
  };
  const result = await saveBakeryProfile(user.id, { ...values, accountNumber: field(form, "accountNumber") });
  if (!result.ok) return { values, error: PROFILE_MESSAGES[result.error] };
  redirect("/dashboard?saved=1");
}
