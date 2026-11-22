"use client";

import { useActionState } from "react";
import {
  approveAction,
  setImageHiddenAction,
  setReviewHiddenAction,
  suspendAction,
  unsuspendAction,
  type AdminState,
} from "@/modules/bakery-admin/actions";

type Action = (prev: AdminState, form: FormData) => Promise<AdminState>;

function Result({ state, pending }: { state: AdminState; pending: boolean }) {
  if (pending) return null;
  if (state.error)
    return (
      <p role="alert" data-testid="form-error" className="mt-2 text-sm text-red-700">
        {state.error}
      </p>
    );
  if (state.notice)
    return (
      <p role="status" data-testid="notice" className="mt-2 text-sm text-green-700">
        {state.notice}
      </p>
    );
  return null;
}

function useAdminAction(action: Action) {
  return useActionState<AdminState, FormData>(action, {});
}

const button = "rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-60";

export function ApproveForm({ slug, version, label }: { slug: string; version: string; label: string }) {
  const [state, action, pending] = useAdminAction(approveAction);
  return (
    <form action={action}>
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="version" value={version} />
      <button type="submit" disabled={pending} className={`${button} bg-green-700 text-white hover:bg-green-800`}>
        {label}
      </button>
      <Result state={state} pending={pending} />
    </form>
  );
}

export function SuspendForm({ slug }: { slug: string }) {
  const [state, action, pending] = useAdminAction(suspendAction);
  return (
    <form action={action} className="space-y-2" aria-label="Түр хаах">
      <input type="hidden" name="slug" value={slug} />
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Түр хаах шалтгаан (эзэнд мэдэгдлээр очно)</span>
        <textarea
          name="reason"
          required
          minLength={5}
          maxLength={500}
          rows={2}
          className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2"
        />
      </label>
      <button type="submit" disabled={pending} className={`${button} bg-red-700 text-white hover:bg-red-800`}>
        Түр хаах
      </button>
      <Result state={state} pending={pending} />
    </form>
  );
}

export function UnsuspendForm({ slug }: { slug: string }) {
  const [state, action, pending] = useAdminAction(unsuspendAction);
  return (
    <form action={action}>
      <input type="hidden" name="slug" value={slug} />
      <button type="submit" disabled={pending} className={`${button} border border-stone-300 hover:bg-stone-100`}>
        Дахин нээх
      </button>
      <Result state={state} pending={pending} />
    </form>
  );
}

export function ImageToggle({ slug, imageKey, hidden }: { slug: string; imageKey: string; hidden: boolean }) {
  const [state, action, pending] = useAdminAction(setImageHiddenAction);
  return (
    <form action={action}>
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="key" value={imageKey} />
      <input type="hidden" name="hidden" value={hidden ? "0" : "1"} />
      <button
        type="submit"
        disabled={pending}
        className={`w-full rounded-md px-2 py-1 text-xs font-medium ${
          hidden ? "bg-stone-800 text-white hover:bg-stone-700" : "border border-stone-300 hover:bg-red-50 hover:text-red-700"
        }`}
      >
        {hidden ? "Буцааж харуулах" : "Нуух"}
      </button>
      {state.error && <p className="mt-1 text-xs text-red-700">{state.error}</p>}
    </form>
  );
}

export function ReviewToggle({ slug, reviewId, hidden }: { slug: string; reviewId: string; hidden: boolean }) {
  const [state, action, pending] = useAdminAction(setReviewHiddenAction);
  return (
    <form action={action}>
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="reviewId" value={reviewId} />
      <input type="hidden" name="hidden" value={hidden ? "0" : "1"} />
      <button
        type="submit"
        disabled={pending}
        className={`rounded-md px-2 py-1 text-xs font-medium ${
          hidden ? "bg-stone-800 text-white hover:bg-stone-700" : "border border-stone-300 hover:bg-red-50 hover:text-red-700"
        }`}
        data-testid="review-toggle"
      >
        {hidden ? "Буцааж харуулах" : "Нуух"}
      </button>
      {state.error && <p className="mt-1 text-xs text-red-700">{state.error}</p>}
    </form>
  );
}
