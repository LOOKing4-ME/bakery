"use server";

import { revalidatePath } from "next/cache";
import { type ApproveError, type SuspendError, requireRole } from "@/modules/identity";
import type { FeatureError } from "@/modules/storefront/featured";
import { type Admin, adminApprove, adminFeature, adminMoveFeatured, adminUnfeature, adminSetImageHidden, adminSetReviewHidden, adminSuspend, adminUnsuspend } from "./decisions";

export type AdminState = { error?: string; notice?: string; at?: number };

const MESSAGES: Record<ApproveError | SuspendError, string> = {
  NOT_FOUND: "Бэйкери олдсонгүй.",
  INCOMPLETE: "Профайл бүрэн бөглөгдөөгүй тул батлах боломжгүй.",
  SUSPENDED: "Түр хаагдсан бэйкерийг батлахгүй — эхлээд дахин нээнэ үү.",
  ALREADY_APPROVED: "Аль хэдийн батлагдсан, данс баталгаажсан байна.",
  CHANGED_SINCE_REVIEW: "Таныг харах хооронд эзэн мэдээллээ өөрчилсөн. Хуудсаа дахин ачаалж шалгана уу.",
  INVALID_REASON: "Шалтгааныг 5–500 тэмдэгтээр бичнэ үү.",
  INVALID_STATE: "Энэ төлөвт тухайн үйлдлийг хийх боломжгүй.",
};

const text = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v : "";
};

/** Every admin action starts here: only admins get past it. */
async function currentAdmin(): Promise<Admin> {
  const user = await requireRole("admin");
  return { id: user.id, label: [user.name, user.email ?? user.phone].filter(Boolean).join(" · ") };
}

function done(slug: string, notice: string): AdminState {
  revalidatePath("/admin");
  revalidatePath(`/admin/bakeries/${slug}`);
  return { notice, at: Date.now() };
}

export async function approveAction(_prev: AdminState, form: FormData): Promise<AdminState> {
  const admin = await currentAdmin();
  const slug = text(form, "slug");
  const version = new Date(text(form, "version"));
  if (Number.isNaN(version.getTime())) return { error: MESSAGES.CHANGED_SINCE_REVIEW };
  const r = await adminApprove(admin, slug, version);
  if (!r.ok) return { error: MESSAGES[r.error] };
  return done(slug, r.value.opened ? "Батлагдлаа. Эзэнд мэдэгдэл илгээлээ." : "Данс баталгаажлаа.");
}

export async function suspendAction(_prev: AdminState, form: FormData): Promise<AdminState> {
  const admin = await currentAdmin();
  const slug = text(form, "slug");
  const r = await adminSuspend(admin, slug, text(form, "reason"));
  if (!r.ok) return { error: MESSAGES[r.error] };
  return done(slug, "Түр хаагдлаа. Эзэнд мэдэгдэл илгээлээ.");
}

export async function unsuspendAction(_prev: AdminState, form: FormData): Promise<AdminState> {
  const admin = await currentAdmin();
  const slug = text(form, "slug");
  const r = await adminUnsuspend(admin, slug);
  if (!r.ok) return { error: MESSAGES[r.error] };
  return done(slug, r.value.status === "approved" ? "Дахин нээгдлээ. Эзэнд мэдэгдэл илгээлээ." : "Шалгах дараалалд буцлаа.");
}

export async function setReviewHiddenAction(_prev: AdminState, form: FormData): Promise<AdminState> {
  const admin = await currentAdmin();
  const slug = text(form, "slug");
  const hidden = text(form, "hidden") === "1";
  const r = await adminSetReviewHidden(admin, slug, text(form, "reviewId"), hidden);
  if (!r.ok) return { error: "Үнэлгээ олдсонгүй. Хуудсаа дахин ачаална уу." };
  return done(slug, hidden ? "Үнэлгээ нуугдлаа." : "Үнэлгээ дахин харагдана.");
}

export async function setImageHiddenAction(_prev: AdminState, form: FormData): Promise<AdminState> {
  const admin = await currentAdmin();
  const slug = text(form, "slug");
  const hidden = text(form, "hidden") === "1";
  const r = await adminSetImageHidden(admin, slug, text(form, "key"), hidden);
  if (!r.ok) return { error: "Зураг олдсонгүй. Хуудсаа дахин ачаална уу." };
  return done(slug, hidden ? "Зураг нуугдлаа." : "Зураг дахин харагдана.");
}

const FEATURE_MESSAGES: Record<FeatureError, string> = {
  NOT_FOUND: "Бэйкери олдсонгүй.",
  NOT_PUBLIC: "Зөвхөн нээлттэй бэйкерийг нэмнэ.",
  NO_PHOTO: "Харагдах бүтээгдэхүүний зураггүй тул нэмэх боломжгүй.",
  FULL: "Дээд тал нь 8 бэйкери. Эхлээд нэгийг хасна уу.",
  ALREADY: "Аль хэдийн нэмэгдсэн байна.",
  NOT_FEATURED: "Жагсаалтад алга. Хуудсаа дахин ачаална уу.",
  AT_EDGE: "Цааш зөөх боломжгүй.",
};

/** Add, remove or move one of the home page's "Санал болгож буй" bakeries. Admin only; saved at once. */
export async function featuredAction(_prev: AdminState, form: FormData): Promise<AdminState> {
  const admin = await currentAdmin();
  const bakeryId = text(form, "bakeryId");
  const op = text(form, "op");
  let r;
  try {
    if (op === "add") r = await adminFeature(admin, bakeryId);
    else if (op === "remove") r = await adminUnfeature(admin, bakeryId);
    else if (op === "up" || op === "down") r = await adminMoveFeatured(admin, bakeryId, op === "up" ? -1 : 1);
    else return { error: "Үйлдэл танигдсангүй." };
  } catch {
    // A serialization conflict with another admin: nothing was written.
    return { error: "Өөр админ зэрэг өөрчилсөн байна. Дахин оролдоно уу." };
  }
  if (!r.ok) return { error: FEATURE_MESSAGES[r.error] };
  revalidatePath("/");
  revalidatePath("/admin/featured");
  return { notice: op === "add" ? "Нэмэгдлээ." : op === "remove" ? "Хасагдлаа." : "Дараалал солигдлоо.", at: Date.now() };
}
