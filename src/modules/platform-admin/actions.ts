"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/modules/identity";
import { DISPUTE_LIMITS, type OpenDisputeError, openDispute } from "./disputes";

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
