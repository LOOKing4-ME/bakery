"use server";

import { revalidatePath } from "next/cache";
import { MESSAGES as ORDER_MESSAGES } from "@/modules/custom-order/messages";
import { requireRole, requireUser } from "@/modules/identity";
import { CATALOG, type Kind } from "./catalog";
import { createCakeOrder } from "./order";
import { type SetupError, addOwnFlavor, saveKind, setCustomCakes, setLeadDays } from "./setup";

export type CakeSetupState = { error?: string; saved?: boolean; at?: number };

const MESSAGES: Record<SetupError, string> = {
  INVALID_INPUT: "Үнийг бүхэл тоогоор (₮) оруулна уу.",
  UNKNOWN_KEY: "Энэ сонголт танигдсангүй. Хуудсаа дахин ачаална уу.",
  NO_BASE_PRICE: "Тэмдэглэсэн хэмжээ бүрт суурь үнэ оруулна уу.",
  TOO_MANY: "Өөрийн амт 10 хүртэл.",
};

const text = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v : "";
};
/** "15,000" → 15000; empty → 0; anything else stays as it is, so the check refuses it. */
const money = (v: string) => (v.trim() === "" ? 0 : /^[\d,\s]+$/.test(v) ? Number(v.replace(/[,\s]/g, "")) : Number.NaN);

async function bakeryId() {
  return (await requireRole("baker")).bakeryId!;
}

function done(): CakeSetupState {
  revalidatePath("/dashboard/storefront/cake");
  return { saved: true, at: Date.now() };
}

/** One tab of "Торт, сонголт, үнэ": every key the page showed, ticked or not, with its price. */
export async function saveCakeKindAction(_prev: CakeSetupState, form: FormData): Promise<CakeSetupState> {
  const id = await bakeryId();
  const kind = text(form, "kind");
  if (!Object.hasOwn(CATALOG, kind)) return { error: MESSAGES.UNKNOWN_KEY };
  const entries = form.getAll("key").map((k) => {
    const key = String(k);
    const grams = text(form, `grams:${key}`).trim();
    return { key, on: form.get(`on:${key}`) === "on", price: money(text(form, `price:${key}`)), minGrams: grams ? Number(grams) : null };
  });
  const r = await saveKind(id, kind as Kind, entries);
  return r.ok ? done() : { error: MESSAGES[r.error] };
}

export async function addOwnFlavorAction(_prev: CakeSetupState, form: FormData): Promise<CakeSetupState> {
  const id = await bakeryId();
  const r = await addOwnFlavor(id, { name: text(form, "name"), hex: text(form, "hex"), price: money(text(form, "price")) });
  return r.ok ? done() : { error: r.error === "INVALID_INPUT" ? "Нэр (40 хүртэл тэмдэгт), өнгө, үнээ оруулна уу." : MESSAGES[r.error] };
}

export async function setLeadDaysAction(_prev: CakeSetupState, form: FormData): Promise<CakeSetupState> {
  const id = await bakeryId();
  const r = await setLeadDays(id, text(form, "days"));
  return r.ok ? done() : { error: "0–60 хоног оруулна уу." };
}

export async function setCustomCakesAction(_prev: CakeSetupState, form: FormData): Promise<CakeSetupState> {
  const id = await bakeryId();
  await setCustomCakes(id, text(form, "on") === "yes");
  revalidatePath("/dashboard");
  return done();
}

export type CakeOrderState = { error?: string; code?: string; at?: number };

/** Sends a cake built in «Өөрийн торт бүтээх». The builder posts its draft as JSON in "cake", plus the hand-over fields. */
export async function createCakeOrderAction(_prev: CakeOrderState, form: FormData): Promise<CakeOrderState> {
  const user = await requireUser();
  let cake: unknown;
  try {
    cake = JSON.parse(text(form, "cake"));
  } catch {
    cake = null;
  }
  if (!cake || typeof cake !== "object") return { error: ORDER_MESSAGES.INVALID_SELECTION, at: Date.now() };
  const files = form.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > 3) return { error: "Жишээ зураг 3 хүртэл.", at: Date.now() };
  const images = await Promise.all(files.map(async (f) => new Uint8Array(await f.arrayBuffer())));
  const input = {
    ...cake,
    eventDate: text(form, "eventDate"),
    slot: text(form, "slot"),
    fulfillment: text(form, "fulfillment"),
    district: text(form, "district"),
    address: text(form, "address"),
    note: text(form, "note"),
  };
  const r = await createCakeOrder(user.id, text(form, "slug"), input, images);
  if (!r.ok) return { error: ORDER_MESSAGES[r.error], at: Date.now() };
  revalidatePath("/orders");
  return { code: r.value.code };
}
