"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/modules/identity";
import { type CreateOrderError, ORDER_LIMITS, createCustomOrder } from "./create";
import { type CustomerOrderError, acceptQuote, cancelOrder } from "./customer";
import { type CreateProductOrderError, PRODUCT_ORDER_LIMITS, createProductOrder } from "./products";

export type OrderFormValues = {
  sizeId: string;
  optionIds: string[];
  eventDate: string;
  eventType: string;
  fulfillment: string;
  district: string;
  address: string;
  note: string;
};

export type OrderFormState = { error?: string; values?: OrderFormValues; at?: number };

const MESSAGES: Record<CreateOrderError, string> = {
  INVALID_INPUT: `Мэдээллээ шалгана уу: огноо, авах арга, хаяг ${ORDER_LIMITS.address}, тайлбар ${ORDER_LIMITS.note} тэмдэгтээс ихгүй.`,
  NOT_FOUND: "Энэ бэйкери одоогоор захиалга авахгүй байна.",
  OWN_BAKERY: "Өөрийн бэйкериэс захиалах боломжгүй.",
  NO_PRICING: "Энэ бэйкери custom тортын үнэ оруулаагүй байна.",
  INVALID_SELECTION: "Сонголт өөрчлөгдсөн байна. Хуудсаа дахин ачаалаад сонгоно уу.",
  DATE_TOO_EARLY: "Энэ огноонд амжихгүй. Хамгийн эрт боломжтой өдрөөс хойш сонгоно уу.",
  DATE_TOO_LATE: "Нэг жилийн дотор огноо сонгоно уу.",
  PICKUP_UNAVAILABLE: "Энэ бэйкериэс очиж авах боломжгүй. Хүргэлт сонгоно уу.",
  DELIVERY_UNAVAILABLE: "Энэ бэйкери хүргэлт хийдэггүй. Очиж авах сонгоно уу.",
  DISTRICT_NOT_SERVED: "Сонгосон дүүрэгт хүргэлт хийдэггүй.",
  ADDRESS_REQUIRED: "Хүргэх хаягаа бичнэ үү.",
  TOO_MANY_IMAGES: `Загварын зураг ${ORDER_LIMITS.images}-аас ихгүй байна.`,
  RATE_LIMITED: "Хэт олон хүсэлт илгээлээ. Нэг цагийн дараа дахин оролдоно уу.",
  EMPTY: "Зураг хоосон байна.",
  TOO_LARGE: "Зураг бүр 5 MB-аас ихгүй байх ёстой.",
  NOT_AN_IMAGE: "Зөвхөн JPG, PNG эсвэл WebP зураг оруулна уу.",
  UNREADABLE: "Зургийг уншиж чадсангүй. Өөр файл оролдоно уу.",
};

const text = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v : "";
};

/** Sends a custom-cake request; on success the customer lands on the order page. */
export async function createCustomOrderAction(_prev: OrderFormState, form: FormData): Promise<OrderFormState> {
  const user = await requireUser();
  const values: OrderFormValues = {
    sizeId: text(form, "sizeId"),
    // Single-choice selects post "" for "none".
    optionIds: form.getAll("optionIds").filter((v): v is string => typeof v === "string" && v !== ""),
    eventDate: text(form, "eventDate"),
    eventType: text(form, "eventType"),
    fulfillment: text(form, "fulfillment"),
    district: text(form, "district"),
    address: text(form, "address"),
    note: text(form, "note"),
  };
  const files = form.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > ORDER_LIMITS.images) return { error: MESSAGES.TOO_MANY_IMAGES, values, at: Date.now() };
  const images = await Promise.all(files.map(async (f) => new Uint8Array(await f.arrayBuffer())));

  const result = await createCustomOrder(user.id, text(form, "slug"), values, images);
  if (!result.ok) return { error: MESSAGES[result.error], values, at: Date.now() };
  redirect(`/orders/${result.value.code}`);
}

export type OrderActionState = { error?: string; at?: number };

const DECISION_MESSAGES: Record<CustomerOrderError, string> = {
  NOT_FOUND: "Захиалга олдсонгүй.",
  INVALID_TRANSITION: "Энэ захиалга дээр одоо үүнийг хийх боломжгүй. Хуудсаа дахин ачаална уу.",
  QUOTE_CHANGED: "Үнийн санал шинэчлэгдсэн, дахин харна уу.",
  CONFLICT: "Захиалга яг одоо өөрчлөгдсөн байна. Хуудсаа дахин ачаалаад шалгана уу.",
};

/** The customer accepts the quote shown to them (its id travels with the form). */
export async function acceptQuoteAction(_prev: OrderActionState, form: FormData): Promise<OrderActionState> {
  const user = await requireUser();
  const code = text(form, "code");
  const r = await acceptQuote(user, code, text(form, "quoteId"));
  revalidatePath(`/orders/${code}`);
  return r.ok ? {} : { error: DECISION_MESSAGES[r.error], at: Date.now() };
}

/** The customer cancels their order before paying. */
export async function cancelOrderAction(_prev: OrderActionState, form: FormData): Promise<OrderActionState> {
  const user = await requireUser();
  const code = text(form, "code");
  const r = await cancelOrder(user, code);
  revalidatePath(`/orders/${code}`);
  return r.ok ? {} : { error: DECISION_MESSAGES[r.error], at: Date.now() };
}

export type ProductOrderFormValues = {
  qty: Record<string, string>;
  eventDate: string;
  eventType: string;
  fulfillment: string;
  district: string;
  address: string;
  note: string;
};

export type ProductOrderFormState = { error?: string; values?: ProductOrderFormValues; at?: number };

const PRODUCT_MESSAGES: Record<CreateProductOrderError, string> = {
  ...MESSAGES,
  INVALID_INPUT: `Мэдээллээ шалгана уу: тоо ширхэг 1–${PRODUCT_ORDER_LIMITS.maxQty}, огноо, авах арга, хаяг ${ORDER_LIMITS.address}, тайлбар ${ORDER_LIMITS.note} тэмдэгтээс ихгүй.`,
  DATE_TOO_EARLY: "Сонгосон бүтээгдэхүүн энэ огноонд амжихгүй. Хамгийн эрт боломжтой өдрөөс хойш сонгоно уу.",
  NO_ITEMS: "Дор хаяж нэг бүтээгдэхүүн сонгоно уу.",
  PRODUCT_UNAVAILABLE: "Сонгосон бүтээгдэхүүний нэг нь одоо захиалга авахгүй байна. Хуудсаа дахин ачаална уу.",
};

/** Orders ready-made products (`qty.<productId>` fields; 0 or empty means not chosen). */
export async function createProductOrderAction(_prev: ProductOrderFormState, form: FormData): Promise<ProductOrderFormState> {
  const user = await requireUser();
  const qty: Record<string, string> = {};
  for (const [name, value] of form.entries()) {
    if (name.startsWith("qty.") && typeof value === "string") qty[name.slice(4)] = value.trim();
  }
  const values: ProductOrderFormValues = {
    qty,
    eventDate: text(form, "eventDate"),
    eventType: text(form, "eventType"),
    fulfillment: text(form, "fulfillment"),
    district: text(form, "district"),
    address: text(form, "address"),
    note: text(form, "note"),
  };
  const items = Object.entries(qty)
    .filter(([, q]) => q !== "" && q !== "0")
    .map(([productId, q]) => ({ productId, qty: q }));

  const result = await createProductOrder(user.id, text(form, "slug"), { ...values, items });
  if (!result.ok) return { error: PRODUCT_MESSAGES[result.error], values, at: Date.now() };
  redirect(`/orders/${result.value.code}`);
}
