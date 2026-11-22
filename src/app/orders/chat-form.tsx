"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef } from "react";
import { type ChatFormState, postMessageAction } from "@/modules/custom-order/chat-actions";
import { FormError } from "@/app/(public)/auth-ui";

export function ChatForm({ code }: { code: string }) {
  const [state, action, pending] = useActionState<ChatFormState, FormData>(postMessageAction, {});
  const form = useRef<HTMLFormElement>(null);
  // Cleared only once the message is in: a refused one keeps what was typed (the form is not reset
  // by React because it is submitted from onSubmit, see order-form.tsx).
  useEffect(() => {
    if (state.sent) form.current?.reset();
  }, [state]);

  return (
    <form
      ref={form}
      action={action}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="mt-3 space-y-2"
      data-testid="chat-form"
    >
      <input type="hidden" name="code" value={code} />
      <label className="block text-sm">
        <span className="sr-only">Мессеж</span>
        <textarea
          name="body"
          rows={2}
          maxLength={1000}
          placeholder="Мессеж бичих…"
          className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-200"
        />
      </label>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-sm">
          <span className="sr-only">Зураг (3 хүртэл)</span>
          <input
            name="images"
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            className="max-w-full text-sm file:mr-2 file:rounded-lg file:border-0 file:bg-stone-200 file:px-3 file:py-1.5"
          />
        </label>
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-amber-700 px-4 py-2 font-medium text-white hover:bg-amber-800 disabled:opacity-60"
        >
          {pending ? "Илгээж байна…" : "Илгээх"}
        </button>
      </div>
      <FormError message={state.error} />
    </form>
  );
}

/** V1 has no realtime: the page re-renders every 20 seconds while it is on screen. */
export function ChatRefresh() {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 20_000);
    return () => clearInterval(id);
  }, [router]);
  return null;
}
