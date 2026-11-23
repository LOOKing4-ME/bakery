"use client";

import { type ReactNode, useEffect, useRef } from "react";

type Props = { open: boolean; onClose: () => void; label: string; children: ReactNode };

/**
 * A panel that rises from the bottom. A native modal dialog: the browser traps focus, closes it on Esc and gives
 * focus back to whatever opened it. Tapping the dark area closes it too.
 */
export function Sheet({ open, onClose, label, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      className="mx-auto mb-0 mt-auto max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-[2rem] bg-page p-0 text-ink backdrop:bg-brand-deep/60"
    >
      {/* Covers the whole panel, so a click on the dialog itself can only be the backdrop. */}
      <div className="px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3">
        <button type="button" aria-label="Хаах" onClick={() => ref.current?.close()} className="mx-auto mb-2 flex h-11 w-24 items-center justify-center rounded-full">
          <span className="h-1.5 w-11 rounded-full bg-line" />
        </button>
        {children}
      </div>
    </dialog>
  );
}
