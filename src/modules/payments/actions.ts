"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/modules/identity";
import { type InvoiceError, openInvoice } from "./invoices";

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

/** The customer asks for a QPay invoice for the deposit or the balance; the page then shows its QR. */
export async function openInvoiceAction(_prev: PaymentActionState, form: FormData): Promise<PaymentActionState> {
  const user = await requireUser();
  const code = text(form, "code");
  const purpose = text(form, "purpose") === "balance" ? "balance" : "deposit";
  const r = await openInvoice(user, code, purpose);
  revalidatePath(`/orders/${code}`);
  return r.ok ? {} : { error: INVOICE_MESSAGES[r.error], at: Date.now() };
}
