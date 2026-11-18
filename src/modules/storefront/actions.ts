"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/modules/identity";
import type { UploadError } from "@/lib/images/process";
import { type FulfillmentError, saveFulfillment } from "./fulfillment";
import {
  addGroup,
  addOption,
  addSize,
  deleteGroup,
  deleteOption,
  deleteSize,
  moveGroup,
  moveSize,
  setMinLeadDays,
  updateGroup,
  updateOption,
  updateSize,
} from "./pricing-admin";
import {
  type PortfolioError,
  addPortfolioItem,
  deletePortfolioItem,
  updatePortfolioItem,
} from "./portfolio";
import { type BrandImage, removeBrandImage, saveIntro, setBrandImage } from "./profile";
import {
  type ProductError,
  addProduct,
  addProductImages,
  deleteProduct,
  removeProductImage,
  updateProduct,
} from "./products";

export type SettingsState = { error?: string; saved?: boolean; at?: number };

const UPLOAD_MESSAGES: Record<UploadError, string> = {
  EMPTY: "Зураг сонгоно уу.",
  TOO_LARGE: "Зураг 5 MB-аас ихгүй байх ёстой.",
  NOT_AN_IMAGE: "Зөвхөн JPG, PNG эсвэл WebP зураг оруулна уу.",
  UNREADABLE: "Зургийг уншиж чадсангүй. Өөр файл оролдоно уу.",
};

const text = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v : "";
};

/** The signed-in owner's bakery id (every storefront edit goes through this). */
async function ownBakeryId(): Promise<string> {
  const user = await requireRole("baker");
  return user.bakeryId!;
}

const brandKind = (form: FormData): BrandImage => (text(form, "kind") === "cover" ? "cover" : "logo");

export async function saveIntroAction(_prev: SettingsState, form: FormData): Promise<SettingsState> {
  const bakeryId = await ownBakeryId();
  const result = await saveIntro(bakeryId, {
    about: text(form, "about"),
    hours: text(form, "hours"),
    district: text(form, "district"),
    eventTypes: form.getAll("eventTypes").filter((v): v is string => typeof v === "string"),
  });
  if (!result.ok) return { error: "Мэдээллээ шалгана уу: танилцуулга 2000, ажлын цаг 200 тэмдэгтээс ихгүй." };
  revalidatePath("/dashboard/storefront");
  return { saved: true, at: Date.now() };
}

export async function uploadBrandImageAction(_prev: SettingsState, form: FormData): Promise<SettingsState> {
  const bakeryId = await ownBakeryId();
  const file = form.get("image");
  const bytes = file instanceof File ? new Uint8Array(await file.arrayBuffer()) : new Uint8Array();
  const result = await setBrandImage(bakeryId, brandKind(form), bytes);
  if (!result.ok) return { error: UPLOAD_MESSAGES[result.error] };
  revalidatePath("/dashboard/storefront");
  return { saved: true, at: Date.now() };
}

export async function removeBrandImageAction(form: FormData): Promise<void> {
  const bakeryId = await ownBakeryId();
  await removeBrandImage(bakeryId, brandKind(form));
  revalidatePath("/dashboard/storefront");
}

// ---------- Custom cake pricing ----------

const PRICING_MESSAGES = {
  INVALID_INPUT: "Утгаа шалгана уу: нэр 1–60 тэмдэгт, үнэ 0-ээс их бүхэл тоо (₮), хугацаа 0–60 хоног.",
  NOT_FOUND: "Энэ мөр олдсонгүй. Хуудсаа дахин ачаална уу.",
  LIMIT_REACHED: "Хязгаарт хүрсэн: хэмжээ 12, бүлэг 10, бүлэг бүрт 20 сонголт хүртэл.",
} as const;

/** One action for every pricing edit; the form's `op` field says which. */
export async function pricingAction(_prev: SettingsState, form: FormData): Promise<SettingsState> {
  const bakeryId = await ownBakeryId();
  const id = text(form, "id");
  const dir = text(form, "dir") === "up" ? "up" : "down";
  const size = { name: text(form, "name"), servings: text(form, "servings"), basePrice: text(form, "price") };
  const group = { name: text(form, "name"), multi: form.has("multi") };
  const option = { name: text(form, "name"), extraPrice: text(form, "price") };

  const ops = {
    addSize: () => addSize(bakeryId, size),
    updateSize: () => updateSize(bakeryId, id, size),
    deleteSize: () => deleteSize(bakeryId, id),
    moveSize: () => moveSize(bakeryId, id, dir),
    addGroup: () => addGroup(bakeryId, group),
    updateGroup: () => updateGroup(bakeryId, id, group),
    deleteGroup: () => deleteGroup(bakeryId, id),
    moveGroup: () => moveGroup(bakeryId, id, dir),
    addOption: () => addOption(bakeryId, text(form, "groupId"), option),
    updateOption: () => updateOption(bakeryId, id, option),
    deleteOption: () => deleteOption(bakeryId, id),
    setLeadDays: () => setMinLeadDays(bakeryId, text(form, "days")),
  } as const;

  const op = text(form, "op") as keyof typeof ops;
  // hasOwn, not `in`: "toString" and friends must not reach the dispatcher.
  if (!Object.hasOwn(ops, op)) return { error: PRICING_MESSAGES.INVALID_INPUT };
  const result = await ops[op]();
  if (!result.ok) return { error: PRICING_MESSAGES[result.error] };
  revalidatePath("/dashboard/storefront/pricing");
  return { saved: true, at: Date.now() };
}

// ---------- Portfolio ----------

const PORTFOLIO_MESSAGES: Record<PortfolioError, string> = {
  ...UPLOAD_MESSAGES,
  INVALID_INPUT: "Арга хэмжээг сонгоно уу; тайлбар 200, хэмжээ 60 тэмдэгтээс ихгүй, үнэ бүхэл тоо.",
  NOT_FOUND: "Энэ зураг олдсонгүй. Хуудсаа дахин ачаална уу.",
  LIMIT_REACHED: "Портфолио 30 зураг хүртэл. Шинийг нэмэхийн өмнө хуучнаас устгана уу.",
};

const portfolioMeta = (form: FormData) => ({
  eventType: text(form, "eventType"),
  caption: text(form, "caption"),
  sizeLabel: text(form, "sizeLabel"),
  approxPrice: text(form, "approxPrice"),
});

export async function addPortfolioAction(_prev: SettingsState, form: FormData): Promise<SettingsState> {
  const bakeryId = await ownBakeryId();
  const file = form.get("image");
  const bytes = file instanceof File ? new Uint8Array(await file.arrayBuffer()) : new Uint8Array();
  const result = await addPortfolioItem(bakeryId, bytes, portfolioMeta(form));
  if (!result.ok) return { error: PORTFOLIO_MESSAGES[result.error] };
  revalidatePath("/dashboard/storefront/portfolio");
  return { saved: true, at: Date.now() };
}

export async function updatePortfolioAction(_prev: SettingsState, form: FormData): Promise<SettingsState> {
  const bakeryId = await ownBakeryId();
  const result = await updatePortfolioItem(bakeryId, text(form, "id"), portfolioMeta(form));
  if (!result.ok) return { error: PORTFOLIO_MESSAGES[result.error] };
  revalidatePath("/dashboard/storefront/portfolio");
  return { saved: true, at: Date.now() };
}

export async function deletePortfolioAction(form: FormData): Promise<void> {
  const bakeryId = await ownBakeryId();
  await deletePortfolioItem(bakeryId, text(form, "id"));
  revalidatePath("/dashboard/storefront/portfolio");
}

// ---------- Ready-made products ----------

const PRODUCT_MESSAGES: Record<ProductError, string> = {
  ...UPLOAD_MESSAGES,
  INVALID_INPUT: "Мэдээллээ шалгана уу: нэр 1–80 тэмдэгт, үнэ 1-ээс их бүхэл тоо, бэлтгэх хугацаа 0–60 хоног.",
  NOT_FOUND: "Энэ бүтээгдэхүүн олдсонгүй. Хуудсаа дахин ачаална уу.",
  LIMIT_REACHED: "Бүтээгдэхүүн 50 хүртэл. Шинийг нэмэхийн өмнө хуучнаас устгана уу.",
  TOO_MANY_IMAGES: "Бүтээгдэхүүн бүрт 4 хүртэл зураг.",
};

const productFields = (form: FormData) => ({
  name: text(form, "name"),
  description: text(form, "description"),
  price: text(form, "price"),
  leadDays: text(form, "leadDays") || "0",
  // An unticked checkbox is simply absent from the form.
  available: form.has("available") ? "on" : "",
});

async function files(form: FormData): Promise<Uint8Array[]> {
  const list = form.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);
  return Promise.all(list.map(async (f) => new Uint8Array(await f.arrayBuffer())));
}

const productsDone = () => {
  revalidatePath("/dashboard/storefront/products");
  return { saved: true, at: Date.now() };
};

export async function addProductAction(_prev: SettingsState, form: FormData): Promise<SettingsState> {
  const bakeryId = await ownBakeryId();
  const result = await addProduct(bakeryId, productFields(form), await files(form));
  return result.ok ? productsDone() : { error: PRODUCT_MESSAGES[result.error] };
}

export async function updateProductAction(_prev: SettingsState, form: FormData): Promise<SettingsState> {
  const bakeryId = await ownBakeryId();
  const result = await updateProduct(bakeryId, text(form, "id"), productFields(form));
  return result.ok ? productsDone() : { error: PRODUCT_MESSAGES[result.error] };
}

export async function addProductImagesAction(_prev: SettingsState, form: FormData): Promise<SettingsState> {
  const bakeryId = await ownBakeryId();
  const result = await addProductImages(bakeryId, text(form, "id"), await files(form));
  return result.ok ? productsDone() : { error: PRODUCT_MESSAGES[result.error] };
}

export async function removeProductImageAction(form: FormData): Promise<void> {
  const bakeryId = await ownBakeryId();
  await removeProductImage(bakeryId, text(form, "id"), text(form, "key"));
  revalidatePath("/dashboard/storefront/products");
}

export async function deleteProductAction(form: FormData): Promise<void> {
  const bakeryId = await ownBakeryId();
  await deleteProduct(bakeryId, text(form, "id"));
  revalidatePath("/dashboard/storefront/products");
}

// ---------- Fulfillment ----------

const FULFILLMENT_MESSAGES: Record<FulfillmentError, string> = {
  INVALID_INPUT: "Хүргэлтийн төлбөр 0-ээс их бүхэл тоо байх ёстой.",
  INVALID_DEPOSIT: "Урьдчилгаа 50–100% хооронд бүхэл тоо байна.",
  NONE_ENABLED: "Очиж авах эсвэл хүргэлтийн аль нэгийг асаана уу.",
  NO_DISTRICTS: "Хүргэх дүүргээ дор хаяж нэгийг сонгоно уу.",
};

export type FulfillmentState = SettingsState & {
  // What was submitted, so the form can show it again after React resets the form.
  values?: {
    pickupEnabled: boolean;
    deliveryEnabled: boolean;
    deliveryFee: string;
    deliveryDistricts: string[];
    depositPercent: string;
  };
};

export async function saveFulfillmentAction(_prev: FulfillmentState, form: FormData): Promise<FulfillmentState> {
  const bakeryId = await ownBakeryId();
  const values = {
    pickupEnabled: form.has("pickupEnabled"),
    deliveryEnabled: form.has("deliveryEnabled"),
    deliveryFee: text(form, "deliveryFee") || "0",
    deliveryDistricts: form.getAll("deliveryDistricts").filter((v): v is string => typeof v === "string"),
    depositPercent: text(form, "depositPercent"),
  };
  // An empty deposit field keeps the saved share.
  const result = await saveFulfillment(bakeryId, { ...values, depositPercent: values.depositPercent || undefined });
  if (!result.ok) return { values, error: FULFILLMENT_MESSAGES[result.error], at: Date.now() };
  revalidatePath("/dashboard/storefront/fulfillment");
  return { values, saved: true, at: Date.now() };
}
