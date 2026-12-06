"use client";

import { inputClass } from "@/components/ui/styles";
import { useActionState } from "react";
import {
  addProductAction,
  addProductImagesAction,
  updateProductAction,
  type SettingsState,
} from "@/modules/storefront/actions";
import { FormError } from "@/app/(public)/auth-ui";

const fileInput = "max-w-full text-sm file:mr-2 file:rounded-full file:border-0 file:bg-tint file:min-h-11 file:px-4 file:font-bold file:text-brand";

type Values = { name: string; description: string; price: string; leadDays: string; available: boolean };

function Fields({ v }: { v: Values }) {
  return (
    <div className="grid gap-3">
      <label className="block text-[15px]">
        <span className="mb-1.5 block font-extrabold">Нэр</span>
        <input name="name" required maxLength={80} defaultValue={v.name} className={inputClass} />
      </label>
      <label className="block text-[15px]">
        <span className="mb-1.5 block font-extrabold">Тайлбар</span>
        <textarea name="description" rows={2} maxLength={1000} defaultValue={v.description} className={inputClass} />
      </label>
      <label className="block text-[15px]">
        <span className="mb-1.5 block font-extrabold">Үнэ ₮</span>
        <input name="price" type="number" required min={1} step={1} defaultValue={v.price} className={inputClass} />
      </label>
      <label className="block text-[15px]">
        <span className="mb-1.5 block font-extrabold">Бэлтгэх хугацаа (хоног)</span>
        <input name="leadDays" type="number" min={0} max={60} step={1} defaultValue={v.leadDays} className={inputClass} />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="available" defaultChecked={v.available} className="accent-brand" />
        Захиалах боломжтой
      </label>
    </div>
  );
}

function Status({ state, pending }: { state: SettingsState; pending: boolean }) {
  return (
    <>
      <FormError message={state.error} />
      {state.saved && !pending && (
        <span role="status" data-testid="saved" className="text-sm text-success">
          ✓ Хадгалагдлаа
        </span>
      )}
    </>
  );
}

export function AddProductForm({ full }: { full: boolean }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(addProductAction, {});
  if (full) return <p className="text-sm text-muted">50 бүтээгдэхүүнд хүрсэн.</p>;
  return (
    <form key={state.at ?? 0} action={action} className="space-y-3" aria-label="Бүтээгдэхүүн нэмэх">
      <Fields v={{ name: "", description: "", price: "", leadDays: "0", available: true }} />
      <label className="block text-[15px]">
        <span className="mb-1.5 block font-extrabold">Зураг (4 хүртэл)</span>
        <input type="file" name="images" multiple accept="image/jpeg,image/png,image/webp" className={fileInput} />
      </label>
      <FormError message={state.error} />
      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-12 items-center justify-center rounded-full bg-brand px-5 py-2 text-center font-extrabold text-on-brand hover:bg-brand-deep disabled:opacity-60"
      >
        {pending ? "Нэмж байна…" : "Бүтээгдэхүүн нэмэх"}
      </button>
    </form>
  );
}

export function EditProductForm({ id, v }: { id: string; v: Values }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(updateProductAction, {});
  return (
    <form action={action} className="space-y-2" aria-label={`Бүтээгдэхүүн ${v.name}`}>
      <input type="hidden" name="id" value={id} />
      <Fields v={v} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" disabled={pending} className="inline-flex min-h-11 items-center justify-center rounded-full bg-tint px-4 py-2 text-center font-bold text-brand">
          Хадгалах
        </button>
        <Status state={state} pending={pending} />
      </div>
    </form>
  );
}

export function AddImagesForm({ id, remaining }: { id: string; remaining: number }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(addProductImagesAction, {});
  if (remaining <= 0) return null;
  return (
    <form key={state.at ?? 0} action={action} className="flex flex-wrap items-center gap-2" aria-label="Зураг нэмэх">
      <input type="hidden" name="id" value={id} />
      <input type="file" name="images" multiple required accept="image/jpeg,image/png,image/webp" aria-label="Нэмэх зураг" className={fileInput} />
      <button type="submit" disabled={pending} className="inline-flex min-h-11 items-center justify-center rounded-full bg-tint px-4 py-2 text-center font-bold text-brand">
        Зураг нэмэх ({remaining})
      </button>
      <FormError message={state.error} />
    </form>
  );
}
