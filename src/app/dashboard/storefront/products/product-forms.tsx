"use client";

import { useActionState } from "react";
import {
  addProductAction,
  addProductImagesAction,
  updateProductAction,
  type SettingsState,
} from "@/modules/storefront/actions";
import { FormError } from "@/app/(public)/auth-ui";

const input =
  "w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-200";
const fileInput = "max-w-full text-sm file:mr-2 file:rounded-lg file:border-0 file:bg-stone-200 file:px-3 file:py-1.5";

type Values = { name: string; description: string; price: string; leadDays: string; available: boolean };

function Fields({ v }: { v: Values }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="block text-sm sm:col-span-2">
        <span className="mb-1 block font-medium">Нэр</span>
        <input name="name" required maxLength={80} defaultValue={v.name} className={input} />
      </label>
      <label className="block text-sm sm:col-span-2">
        <span className="mb-1 block font-medium">Тайлбар</span>
        <textarea name="description" rows={2} maxLength={1000} defaultValue={v.description} className={input} />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Үнэ ₮</span>
        <input name="price" type="number" required min={1} step={1} defaultValue={v.price} className={input} />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Бэлтгэх хугацаа (хоног)</span>
        <input name="leadDays" type="number" min={0} max={60} step={1} defaultValue={v.leadDays} className={input} />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="available" defaultChecked={v.available} className="accent-amber-700" />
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
        <span role="status" data-testid="saved" className="text-sm text-green-700">
          ✓ Хадгалагдлаа
        </span>
      )}
    </>
  );
}

export function AddProductForm({ full }: { full: boolean }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(addProductAction, {});
  if (full) return <p className="text-sm text-stone-600">50 бүтээгдэхүүнд хүрсэн.</p>;
  return (
    <form key={state.at ?? 0} action={action} className="space-y-3" aria-label="Бүтээгдэхүүн нэмэх">
      <Fields v={{ name: "", description: "", price: "", leadDays: "0", available: true }} />
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Зураг (4 хүртэл)</span>
        <input type="file" name="images" multiple accept="image/jpeg,image/png,image/webp" className={fileInput} />
      </label>
      <FormError message={state.error} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-medium text-white hover:bg-amber-800 disabled:opacity-60"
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
        <button type="submit" disabled={pending} className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-100">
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
      <button type="submit" disabled={pending} className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-100">
        Зураг нэмэх ({remaining})
      </button>
      <FormError message={state.error} />
    </form>
  );
}
