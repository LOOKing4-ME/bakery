"use client";

import { useActionState } from "react";
import { pricingAction, type SettingsState } from "@/modules/storefront/actions";

/**
 * A small form bound to the pricing action. `op` and hidden fields say what to do; errors show
 * right under the form that caused them.
 */
export function ActionForm({
  op,
  hidden = {},
  className,
  children,
  label,
}: {
  op: string;
  hidden?: Record<string, string>;
  className?: string;
  children: React.ReactNode;
  label?: string;
}) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(pricingAction, {});
  return (
    <form action={action} className={className} aria-label={label} aria-busy={pending}>
      <input type="hidden" name="op" value={op} />
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {children}
      {state.saved && !pending && (
        <span role="status" data-testid="saved" className="text-sm text-green-700">
          ✓ Хадгалагдлаа
        </span>
      )}
      {state.error && (
        <p role="alert" data-testid="form-error" className="w-full basis-full text-sm text-red-700">
          {state.error}
        </p>
      )}
    </form>
  );
}
