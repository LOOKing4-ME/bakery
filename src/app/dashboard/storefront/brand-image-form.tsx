"use client";

import Image from "next/image";
import { useActionState } from "react";
import { removeBrandImageAction, uploadBrandImageAction, type SettingsState } from "@/modules/storefront/actions";
import { FormError } from "@/app/(public)/auth-ui";

export function BrandImageForm({
  kind,
  label,
  url,
  hidden = false,
}: {
  kind: "logo" | "cover";
  label: string;
  url: string | null;
  hidden?: boolean;
}) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(uploadBrandImageAction, {});
  const isLogo = kind === "logo";

  return (
    <div className="space-y-3" data-testid={`${kind}-section`}>
      <p className="text-sm font-medium">{label}</p>
      <div
        className={`relative overflow-hidden border border-stone-200 bg-stone-100 ${
          isLogo ? "size-24 rounded-full" : "aspect-[3/1] w-full rounded-lg"
        }`}
      >
        {hidden ? (
          <span
            data-testid={`${kind}-hidden`}
            className="absolute inset-0 flex items-center justify-center bg-red-50 p-1 text-center text-xs font-medium text-red-800"
          >
            Админ нуусан
          </span>
        ) : url ? (
          <Image src={url} alt={label} fill unoptimized className="object-cover" data-testid={`${kind}-preview`} />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-xs text-stone-400">Зураггүй</span>
        )}
      </div>

      <form action={action} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="kind" value={kind} />
        <input
          type="file"
          name="image"
          accept="image/jpeg,image/png,image/webp"
          required
          aria-label={`${label} файл`}
          className="max-w-full text-sm file:mr-2 file:rounded-lg file:border-0 file:bg-stone-200 file:px-3 file:py-1.5"
        />
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-amber-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-800 disabled:opacity-60"
        >
          {pending ? "Илгээж байна…" : "Оруулах"}
        </button>
      </form>
      <FormError message={state.error} />

      {url && (
        <form action={removeBrandImageAction}>
          <input type="hidden" name="kind" value={kind} />
          <button type="submit" className="text-sm text-stone-500 hover:text-red-700">
            Устгах
          </button>
        </form>
      )}
      <p className="text-xs text-stone-500">JPG, PNG, WebP · 5 MB хүртэл · байршлын мэдээллийг автоматаар арилгана</p>
    </div>
  );
}
