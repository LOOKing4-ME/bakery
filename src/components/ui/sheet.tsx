"use client";

import { type PointerEvent, type ReactNode, useEffect, useRef } from "react";

type Props = { open: boolean; onClose: () => void; label: string; children: ReactNode };

const CLOSE_AFTER_PX = 90;

/**
 * A panel that rises from the bottom. A native modal dialog: the browser traps focus, closes it on Esc and gives
 * focus back to whatever opened it. Tapping the dark area, the handle, or pulling the handle down closes it too.
 */
export function Sheet({ open, onClose, label, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const pull = useRef<{ from: number; by: number } | null>(null);
  const pulled = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const place = (y: number | null) => {
    const dialog = ref.current;
    if (!dialog) return;
    // Straight under the finger: no easing while it is held.
    dialog.style.transition = y === null ? "" : "none";
    dialog.style.transform = y ? `translateY(${y}px)` : "";
  };

  const onPointerDown = (e: PointerEvent) => {
    pull.current = { from: e.clientY, by: 0 };
    pulled.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!pull.current) return;
    pull.current.by = Math.max(0, e.clientY - pull.current.from);
    if (pull.current.by > 6) pulled.current = true;
    place(pull.current.by);
  };
  const onPointerEnd = () => {
    if (!pull.current) return;
    const { by } = pull.current;
    pull.current = null;
    place(null);
    if (by > CLOSE_AFTER_PX) ref.current?.close();
  };

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      className="sheet mx-auto mb-0 mt-auto max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-[2rem] bg-page p-0 text-ink"
    >
      {/* Covers the whole panel, so a click on the dialog itself can only be the backdrop. */}
      <div className="px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3">
        <button
          type="button"
          aria-label="Хаах"
          data-testid="sheet-handle"
          // The click that ends a pull is not a tap.
          onClick={() => {
            if (!pulled.current) ref.current?.close();
            pulled.current = false;
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          className="mx-auto mb-2 flex h-11 w-24 touch-none items-center justify-center rounded-full"
        >
          <span className="h-1.5 w-11 rounded-full bg-line" />
        </button>
        {children}
      </div>
    </dialog>
  );
}
