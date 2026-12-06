"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/modules/identity";
import { type BakerOrderError, QUOTE_LIMITS, declineOrder, sendQuote } from "./baker";
import { acceptProducts } from "./products";

export type BakerFormState = { error?: string; saved?: boolean; at?: number };

const MESSAGES: Record<BakerOrderError, string> = {
  NOT_FOUND: "Захиалга олдсонгүй.",
  INVALID_INPUT: `Үнийг бүхэл төгрөгөөр бичнэ үү. Тайлбар ${QUOTE_LIMITS.note}, шалтгаан ${QUOTE_LIMITS.reasonMin}–${QUOTE_LIMITS.reasonMax} тэмдэгт.`,
  NOTE_REQUIRED: "Тооцоолсон үнээс өөр бол яагаад өөр болсныг тайлбарт бичнэ үү.",
  INVALID_TRANSITION: "Энэ захиалга дээр одоо үүнийг хийх боломжгүй. Хуудсаа дахин ачаална уу.",
  CONFLICT: "Захиалга яг одоо өөрчлөгдсөн байна. Хуудсаа дахин ачаалаад шалгана уу.",
};

const text = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v : "";
};

/** The тогооч sends or replaces the price for a custom cake. */
export async function sendQuoteAction(_prev: BakerFormState, form: FormData): Promise<BakerFormState> {
  const user = await requireRole("baker");
  const code = text(form, "code");
  const r = await sendQuote(user, code, { cakePrice: text(form, "cakePrice").replace(/[\s,₮]/g, ""), note: text(form, "note") });
  if (!r.ok) return { error: MESSAGES[r.error], at: Date.now() };
  revalidatePath(`/dashboard/orders/${code}`);
  return { saved: true, at: Date.now() };
}

/** The тогооч turns the request down with a reason. */
export async function declineOrderAction(_prev: BakerFormState, form: FormData): Promise<BakerFormState> {
  const user = await requireRole("baker");
  const code = text(form, "code");
  const r = await declineOrder(user, code, { reason: text(form, "reason") });
  if (!r.ok) return { error: MESSAGES[r.error], at: Date.now() };
  revalidatePath(`/dashboard/orders/${code}`);
  return { saved: true, at: Date.now() };
}

/** The тогооч takes a ready-made product order; the customer then has 24 hours to pay the deposit. */
export async function acceptProductsAction(_prev: BakerFormState, form: FormData): Promise<BakerFormState> {
  const user = await requireRole("baker");
  const code = text(form, "code");
  const r = await acceptProducts(user, code);
  if (!r.ok) return { error: MESSAGES[r.error], at: Date.now() };
  revalidatePath(`/dashboard/orders/${code}`);
  return { saved: true, at: Date.now() };
}
