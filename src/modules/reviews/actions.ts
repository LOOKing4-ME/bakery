"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/modules/identity";
import { REVIEW_LIMITS, type ReviewError, submitReview } from "./review";

export type ReviewFormState = { error?: string; saved?: boolean; values?: { rating: string; comment: string }; at?: number };

const MESSAGES: Record<ReviewError, string> = {
  NOT_FOUND: "Захиалга олдсонгүй.",
  INVALID_INPUT: `1–5 од сонгоно уу. Сэтгэгдэл ${REVIEW_LIMITS.comment} тэмдэгтээс ихгүй.`,
  INVALID_TRANSITION: "Хүлээлгэж өгсөн захиалгыг л үнэлнэ.",
  RATE_LIMITED: "Хэт олон удаа илгээлээ. Нэг цагийн дараа дахин оролдоно уу.",
};

const text = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v : "";
};

/** The customer rates (or re-rates) their handed-over order. */
export async function submitReviewAction(_prev: ReviewFormState, form: FormData): Promise<ReviewFormState> {
  const user = await requireUser();
  const code = text(form, "code");
  const values = { rating: text(form, "rating"), comment: text(form, "comment") };
  const r = await submitReview(user, code, values);
  if (!r.ok) return { error: MESSAGES[r.error], values, at: Date.now() };
  revalidatePath(`/orders/${code}`);
  return { saved: true, values, at: Date.now() };
}
