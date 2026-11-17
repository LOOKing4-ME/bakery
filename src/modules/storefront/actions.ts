"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/modules/identity";
import type { UploadError } from "@/lib/images/process";
import { type BrandImage, removeBrandImage, saveIntro, setBrandImage } from "./profile";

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
