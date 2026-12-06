"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/modules/identity";
import { CHAT_LIMITS, type ChatError, postMessage } from "./chat";

export type ChatFormState = { error?: string; sent?: boolean; at?: number };

const MESSAGES: Record<ChatError, string> = {
  NOT_FOUND: "Захиалга олдсонгүй.",
  INVALID_INPUT: `Мессеж эсвэл зураг оруулна уу (${CHAT_LIMITS.body} тэмдэгтээс ихгүй).`,
  CHAT_CLOSED: "Захиалга хаагдсанаас хойш 7 хоног өнгөрсөн тул чат зөвхөн уншигдана.",
  TOO_MANY_IMAGES: `Нэг мессежинд ${CHAT_LIMITS.images} хүртэл зураг.`,
  RATE_LIMITED: "Хэт олон мессеж илгээлээ. Хэдэн минутын дараа дахин оролдоно уу.",
  EMPTY: "Зураг хоосон байна.",
  TOO_LARGE: "Зураг бүр 5 MB-аас ихгүй байх ёстой.",
  NOT_AN_IMAGE: "Зөвхөн JPG, PNG эсвэл WebP зураг оруулна уу.",
  UNREADABLE: "Зургийг уншиж чадсангүй. Өөр файл оролдоно уу.",
};

/** Posts a chat message on an order the user takes part in (as its customer or its bakery's тогооч). */
export async function postMessageAction(_prev: ChatFormState, form: FormData): Promise<ChatFormState> {
  const user = await requireUser();
  const code = typeof form.get("code") === "string" ? (form.get("code") as string) : "";
  const files = form.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > CHAT_LIMITS.images) return { error: MESSAGES.TOO_MANY_IMAGES, at: Date.now() };
  const images = await Promise.all(files.map(async (f) => new Uint8Array(await f.arrayBuffer())));
  const r = await postMessage(user, code, { body: form.get("body") ?? "" }, images);
  if (!r.ok) return { error: MESSAGES[r.error], at: Date.now() };
  revalidatePath(`/orders/${code}`);
  revalidatePath(`/dashboard/orders/${code}`);
  return { sent: true, at: Date.now() };
}
