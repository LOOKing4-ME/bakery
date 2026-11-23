"use server";

import { revalidatePath } from "next/cache";
import { requireRole, requireUser } from "@/modules/identity";
import { type CancelPaidError, bakerCancel, cancelPaid } from "./cancel";
import { type CheckError, checkPayment, simulatePayment } from "./customer";
import { type FulfilError, handOver, markReady } from "./fulfil";
import { type InvoiceError, openInvoice } from "./invoices";
import { type Admin, type PayoutError, recordPayout, revealPayoutAccount } from "./payouts";

export type PaymentActionState = { error?: string; at?: number };

const INVOICE_MESSAGES: Record<InvoiceError, string> = {
  NOT_FOUND: "Захиалга олдсонгүй.",
  INVALID_TRANSITION: "Энэ захиалга одоо төлбөр хүлээгээгүй байна. Хуудсаа дахин ачаална уу.",
  RATE_LIMITED: "Хэт олон оролдлоо. 10 минутын дараа дахин оролдоно уу.",
  GATEWAY_UNAVAILABLE: "QPay-тэй холбогдож чадсангүй. Түр хүлээгээд дахин оролдоно уу.",
  GATEWAY_REJECTED: "QPay нэхэмжлэх үүсгэсэнгүй. Дахин оролдоод болохгүй бол тогоочтой холбогдоно уу.",
};

const text = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v : "";
};

const CHECK_MESSAGES: Record<CheckError, string> = {
  NOT_FOUND: "Захиалга олдсонгүй.",
  NO_INVOICE: "Төлөх нэхэмжлэх алга. Эхлээд \"төлөх\" товчийг дарна уу.",
  NOT_PAID: "Төлбөр хараахан орж ирээгүй байна. Төлсөн бол хэдэн секундын дараа дахин шалгана уу.",
  AMOUNT_MISMATCH: "Төлсөн дүн нэхэмжлэхтэй таарахгүй байна. Тогоочтой холбогдоно уу.",
  GATEWAY_UNAVAILABLE: INVOICE_MESSAGES.GATEWAY_UNAVAILABLE,
  GATEWAY_REJECTED: "QPay энэ нэхэмжлэхийг танихгүй байна. Тогоочтой холбогдоно уу.",
};

const LATE = "Захиалга хаагдсаны дараа төлбөр орсон тул буцаана. Буцаасан тухай мэдэгдэл ирнэ.";

const purposeOf = (form: FormData) => (text(form, "purpose") === "balance" ? "balance" : "deposit");

/** "Төлбөр шалгах": checks the invoice with QPay now, in case its callback has not arrived. */
export async function checkPaymentAction(_prev: PaymentActionState, form: FormData): Promise<PaymentActionState> {
  const user = await requireUser();
  const code = text(form, "code");
  const r = await checkPayment(user, code, purposeOf(form));
  revalidatePath(`/orders/${code}`);
  if (!r.ok) return { error: CHECK_MESSAGES[r.error], at: Date.now() };
  return r.value.outcome === "late" ? { error: LATE, at: Date.now() } : {};
}

/** Development only: pretends the open invoice was paid (memory gateway). NOT_FOUND anywhere else. */
export async function simulatePaymentAction(_prev: PaymentActionState, form: FormData): Promise<PaymentActionState> {
  const user = await requireUser();
  const code = text(form, "code");
  const r = await simulatePayment(user, code, purposeOf(form));
  revalidatePath(`/orders/${code}`);
  if (!r.ok) return { error: CHECK_MESSAGES[r.error], at: Date.now() };
  return r.value.outcome === "late" ? { error: LATE, at: Date.now() } : {};
}

/** The customer asks for a QPay invoice for the deposit or the balance; the page then shows its QR. */
export async function openInvoiceAction(_prev: PaymentActionState, form: FormData): Promise<PaymentActionState> {
  const user = await requireUser();
  const code = text(form, "code");
  const r = await openInvoice(user, code, purposeOf(form));
  revalidatePath(`/orders/${code}`);
  return r.ok ? {} : { error: INVOICE_MESSAGES[r.error], at: Date.now() };
}

const FULFIL_MESSAGES: Record<FulfilError, string> = {
  NOT_FOUND: "Захиалга олдсонгүй.",
  INVALID_TRANSITION: "Энэ захиалга дээр одоо үүнийг хийх боломжгүй. Хуудсаа дахин ачаална уу.",
  CONFLICT: "Захиалга яг одоо өөрчлөгдсөн байна. Хуудсаа дахин ачаалаад шалгана уу.",
};

/** The тогооч marks a paid order ready (the customer is then asked for the balance). */
export async function markReadyAction(_prev: PaymentActionState, form: FormData): Promise<PaymentActionState> {
  const user = await requireRole("baker");
  const code = text(form, "code");
  const r = await markReady(user, code);
  revalidatePath(`/dashboard/orders/${code}`);
  return r.ok ? {} : { error: FULFIL_MESSAGES[r.error], at: Date.now() };
}

/** The тогооч hands over a fully paid order. */
export async function handOverAction(_prev: PaymentActionState, form: FormData): Promise<PaymentActionState> {
  const user = await requireRole("baker");
  const code = text(form, "code");
  const r = await handOver(user, code);
  revalidatePath(`/dashboard/orders/${code}`);
  return r.ok ? {} : { error: FULFIL_MESSAGES[r.error], at: Date.now() };
}

const CANCEL_MESSAGES: Record<CancelPaidError, string> = {
  ...FULFIL_MESSAGES,
  INVALID_INPUT: "Цуцлах шалтгаанаа 5–500 тэмдэгтээр бичнэ үү.",
};

/** The тогооч cancels a paid order with a reason; the customer gets everything back. */
export async function bakerCancelAction(_prev: PaymentActionState, form: FormData): Promise<PaymentActionState> {
  const user = await requireRole("baker");
  const code = text(form, "code");
  const r = await bakerCancel(user, code, { reason: text(form, "reason") });
  revalidatePath(`/dashboard/orders/${code}`);
  return r.ok ? {} : { error: CANCEL_MESSAGES[r.error], at: Date.now() };
}

/** The customer cancels while the order is being made; the deposit stays with the тогооч. */
export async function cancelPaidAction(_prev: PaymentActionState, form: FormData): Promise<PaymentActionState> {
  const user = await requireUser();
  const code = text(form, "code");
  const r = await cancelPaid(user, code);
  revalidatePath(`/orders/${code}`);
  return r.ok ? {} : { error: CANCEL_MESSAGES[r.error], at: Date.now() };
}

// ---------- Payouts (admin) ----------

async function currentAdmin(): Promise<Admin> {
  const user = await requireRole("admin");
  return { id: user.id, label: [user.name, user.email ?? user.phone].filter(Boolean).join(" · ") };
}

export type RevealState = { account?: { bank: string; accountNumber: string; holderName: string }; error?: string };

/** "Дансыг харах": the full account number, into this admin's page state only (audit-logged). */
export async function revealAccountAction(_prev: RevealState, form: FormData): Promise<RevealState> {
  const admin = await currentAdmin();
  const r = await revealPayoutAccount(admin, text(form, "bakeryId"));
  return r.ok ? { account: r.value } : { error: "Данс олдсонгүй." };
}

const PAYOUT_MESSAGES: Record<PayoutError, string> = {
  NOT_FOUND: "Бэйкери олдсонгүй.",
  INVALID_INPUT: "Дүн (бүхэл төгрөг) ба гүйлгээний дугаараа (3–64 тэмдэгт) шалгана уу.",
  BANK_NOT_VERIFIED: "Данс баталгаажаагүй тул шилжүүлэх боломжгүй.",
  MORE_THAN_PAYABLE: "Шилжүүлэх боломжтой дүнгээс их байна. Хуудсаа дахин ачаална уу.",
  DUPLICATE_REFERENCE: "Энэ гүйлгээний дугаар аль хэдийн бүртгэгдсэн.",
};

/** The admin records a bank transfer they made to a bakery. */
export async function recordPayoutAction(_prev: PaymentActionState, form: FormData): Promise<PaymentActionState> {
  const admin = await currentAdmin();
  const r = await recordPayout(admin, text(form, "bakeryId"), { amount: text(form, "amount"), bankRef: text(form, "bankRef") });
  revalidatePath("/admin/payouts");
  return r.ok ? {} : { error: PAYOUT_MESSAGES[r.error], at: Date.now() };
}
