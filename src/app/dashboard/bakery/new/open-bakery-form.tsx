"use client";

import { useActionState, useState } from "react";
import { openBakeryAction, type OpenBakeryState } from "@/modules/identity/actions";
import { suggestSlug } from "@/modules/identity/slug";
import { FormError, SubmitButton } from "@/app/(public)/auth-ui";

const inputClass =
  "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-200";

export function OpenBakeryForm({ defaultPhone }: { defaultPhone: string }) {
  const [state, action, pending] = useActionState<OpenBakeryState, FormData>(openBakeryAction, {});
  const [name, setName] = useState(state.values?.name ?? "");
  const [slug, setSlug] = useState(state.values?.slug ?? "");
  // Keep suggesting an address from the name until the owner types one themselves.
  const [slugEdited, setSlugEdited] = useState(Boolean(state.values?.slug));

  return (
    <form action={action} className="space-y-4">
      <FormError message={state.error} />

      <label className="block">
        <span className="mb-1 block text-sm font-medium">Бэйкерийн нэр</span>
        <input
          name="name"
          required
          maxLength={80}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (!slugEdited) setSlug(suggestSlug(e.target.value));
          }}
          className={inputClass}
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium">Дэлгүүрийн хаяг</span>
        <div className="flex items-stretch overflow-hidden rounded-lg border border-stone-300 bg-white focus-within:border-amber-600 focus-within:ring-2 focus-within:ring-amber-200">
          <span className="flex items-center bg-stone-100 px-3 text-sm text-stone-500">/b/</span>
          <input
            name="slug"
            required
            minLength={3}
            maxLength={40}
            value={slug}
            onChange={(e) => {
              setSlug(e.target.value);
              setSlugEdited(true);
            }}
            className="min-w-0 flex-1 px-3 py-2 outline-none"
            aria-describedby="slug-hint"
          />
        </div>
        <span id="slug-hint" className="mt-1 block text-xs text-stone-500">
          Латин жижиг үсэг, тоо, зураас. Үйлчлүүлэгчид энэ хаягаар таны дэлгүүрт орно.
        </span>
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium">Холбоо барих утас</span>
        <input
          name="phone"
          type="tel"
          inputMode="tel"
          required
          defaultValue={state.values?.phone ?? defaultPhone}
          className={inputClass}
        />
      </label>

      <SubmitButton pending={pending}>{pending ? "Нээж байна…" : "Бэйкери нээх"}</SubmitButton>
    </form>
  );
}
