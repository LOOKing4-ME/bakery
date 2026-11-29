"use client";

import { useActionState } from "react";
import { type AvatarState, removeAvatarAction, setAvatarAction } from "@/modules/identity/actions";

/** The profile photo: tap it to choose a new one (sent as soon as it is picked); «Устгах» goes back to the initial. */
export function AvatarForm({ name, url }: { name: string; url: string | null }) {
  const [state, action, pending] = useActionState<AvatarState, FormData>(setAvatarAction, {});
  return (
    <div className="flex flex-col items-center gap-1">
      <form action={action}>
        <label className="relative flex size-[72px] shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full bg-surface text-[28px] font-extrabold has-focus-visible:outline-2 has-focus-visible:outline-brand">
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element -- a small public image, like the bakery logo
            <img src={url} alt="" className="size-full object-cover" data-testid="avatar-image" />
          ) : (
            <span aria-hidden>{name.slice(0, 1)}</span>
          )}
          <span className="absolute inset-x-0 bottom-0 bg-ink/55 py-0.5 text-center text-[10px] font-bold text-surface">{pending ? "…" : "Солих"}</span>
          <input
            type="file"
            name="image"
            accept="image/jpeg,image/png,image/webp"
            aria-label="Профайлын зураг солих"
            disabled={pending}
            onChange={(e) => e.currentTarget.files?.length && e.currentTarget.form?.requestSubmit()}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
      </form>
      {url && (
        <form action={removeAvatarAction}>
          <button type="submit" className="min-h-11 px-2 text-xs font-bold text-muted">
            Устгах
          </button>
        </form>
      )}
      {state.error && (
        <p role="alert" className="max-w-40 text-center text-xs font-bold text-danger">
          {state.error}
        </p>
      )}
    </div>
  );
}
