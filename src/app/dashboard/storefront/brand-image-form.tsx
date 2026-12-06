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
      <p className="text-sm font-bold">{label}</p>
      <div
        className={`relative overflow-hidden border border-line bg-field ${
          isLogo ? "size-24 rounded-full" : "aspect-[3/1] w-full rounded-2xl"
        }`}
      >
        {hidden ? (
          <span
            data-testid={`${kind}-hidden`}
            className="absolute inset-0 flex items-center justify-center bg-danger-soft p-1 text-center text-xs font-bold text-danger"
          >
            Админ нуусан
          </span>
        ) : url ? (
          <Image src={url} alt={label} fill unoptimized className="object-cover" data-testid={`${kind}-preview`} />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-xs text-muted">Зураггүй</span>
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
          className="max-w-full text-sm file:mr-2 file:rounded-full file:border-0 file:bg-tint file:min-h-11 file:px-4 file:font-bold file:text-brand"
        />
        <button
          type="submit"
          disabled={pending}
          className="inline-flex min-h-12 items-center justify-center rounded-full bg-brand px-5 py-2 text-center font-extrabold text-on-brand hover:bg-brand-deep disabled:opacity-60"
        >
          {pending ? "Илгээж байна…" : "Оруулах"}
        </button>
      </form>
      <FormError message={state.error} />

      {url && (
        <form action={removeBrandImageAction}>
          <input type="hidden" name="kind" value={kind} />
          <button type="submit" className="min-h-11 text-[15px] font-bold text-danger">
            Устгах
          </button>
        </form>
      )}
      <p className="text-xs text-muted">JPG, PNG, WebP · 5 MB хүртэл · байршлын мэдээллийг автоматаар арилгана</p>
    </div>
  );
}
