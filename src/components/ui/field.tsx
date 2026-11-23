import type { ReactNode } from "react";

type Props = { label: string; hint?: string; error?: string; children: ReactNode };

/** A labelled form control. The control is the child, so inputs, selects and textareas all fit. */
export function Field({ label, hint, error, children }: Props) {
  return (
    <label className="block text-[15px]">
      <span className="mb-1.5 block font-extrabold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-sm text-muted">{hint}</span>}
      {error && (
        <span role="alert" className="mt-1 block text-sm font-bold text-danger">
          {error}
        </span>
      )}
    </label>
  );
}
