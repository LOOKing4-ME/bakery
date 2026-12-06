"use server";

import { revalidatePath } from "next/cache";
import { requireRole, requireUser } from "@/modules/identity";
import { type Admin, DISPUTE_LIMITS, type OpenDisputeError, type ResolveError, openDispute, resolveDispute } from "./disputes";
import { type RefundActionError, recordManualRefund, retryRefund } from "./refunds";

export type DisputeFormState = { error?: string; reason?: string; at?: number };

const OPEN_MESSAGES: Record<OpenDisputeError, string> = {
  NOT_FOUND: "Захиалга олдсонгүй.",
  INVALID_INPUT: `Асуудлаа ${DISPUTE_LIMITS.reasonMin}–${DISPUTE_LIMITS.reasonMax} тэмдэгтээр тайлбарлана уу.`,
  WINDOW_CLOSED: "Хүлээлгэж өгснөөс хойш 48 цаг өнгөрсөн тул асуудал мэдэгдэх боломжгүй.",
  ALREADY_OPENED: "Энэ захиалгад асуудал аль хэдийн мэдэгдсэн байна.",
  TOO_MANY_IMAGES: `Зураг ${DISPUTE_LIMITS.images}-аас ихгүй байна.`,
  EMPTY: "Зураг хоосон байна.",
  TOO_LARGE: "Зураг бүр 5 MB-аас ихгүй байх ёстой.",
  NOT_AN_IMAGE: "Зөвхөн JPG, PNG эсвэл WebP зураг оруулна уу.",
  UNREADABLE: "Зургийг уншиж чадсангүй. Өөр файл оролдоно уу.",
};

const text = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v : "";
};

/** The customer reports a problem with a handed-over order (reason and up to 3 photos). */
export async function openDisputeAction(_prev: DisputeFormState, form: FormData): Promise<DisputeFormState> {
  const user = await requireUser();
  const code = text(form, "code");
  const reason = text(form, "reason");
  const files = form.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > DISPUTE_LIMITS.images) return { error: OPEN_MESSAGES.TOO_MANY_IMAGES, reason, at: Date.now() };
  const images = await Promise.all(files.map(async (f) => new Uint8Array(await f.arrayBuffer())));
  const r = await openDispute(user, code, { reason }, images);
  if (!r.ok) return { error: OPEN_MESSAGES[r.error], reason, at: Date.now() };
  revalidatePath(`/orders/${code}`);
  return {};
}

// ---------- Admin ----------

async function currentAdmin(): Promise<Admin> {
  const user = await requireRole("admin");
  return { id: user.id, label: [user.name, user.email ?? user.phone].filter(Boolean).join(" · ") };
}

export type AdminFormState = { error?: string; notice?: string; at?: number };

const RESOLVE_MESSAGES: Record<ResolveError, string> = {
  NOT_FOUND: "Маргаан олдсонгүй.",
  INVALID_INPUT: "Шийдвэрээ сонгоод шалтгаанаа (5–500) бичнэ үү; хэсэгчилсэн дүн төлсөн дүнгээс ихгүй.",
  ALREADY_RESOLVED: "Энэ маргааныг аль хэдийн шийдсэн байна.",
};

/** The admin decides a dispute: full, partial (with an amount) or reject. */
export async function resolveDisputeAction(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const admin = await currentAdmin();
  const id = text(form, "disputeId");
  const r = await resolveDispute(admin, id, { outcome: text(form, "outcome"), amount: text(form, "amount"), reason: text(form, "reason") });
  revalidatePath(`/admin/disputes/${id}`);
  revalidatePath("/admin/disputes");
  return r.ok ? { notice: "Шийдвэр хадгалагдлаа.", at: Date.now() } : { error: RESOLVE_MESSAGES[r.error], at: Date.now() };
}

const REFUND_MESSAGES: Record<RefundActionError, string> = {
  NOT_OPEN: "Энэ буцаалт аль хэдийн шийдэгдсэн байна. Хуудсаа дахин ачаална уу.",
  INVALID_INPUT: "Гүйлгээний дугаараа (3–64 тэмдэгт) бичнэ үү.",
};

export async function retryRefundAction(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const admin = await currentAdmin();
  const r = await retryRefund(admin, text(form, "refundId"));
  revalidatePath("/admin/refunds");
  if (!r.ok) return { error: REFUND_MESSAGES[r.error], at: Date.now() };
  return r.value.status === "done" ? { notice: "Буцаалт амжилттай.", at: Date.now() } : { error: "QPay дахин татгалзлаа. Гараар буцаана уу.", at: Date.now() };
}

export async function recordManualRefundAction(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const admin = await currentAdmin();
  const r = await recordManualRefund(admin, text(form, "refundId"), { bankRef: text(form, "bankRef") });
  revalidatePath("/admin/refunds");
  return r.ok ? { notice: "Бүртгэгдлээ.", at: Date.now() } : { error: REFUND_MESSAGES[r.error], at: Date.now() };
}
