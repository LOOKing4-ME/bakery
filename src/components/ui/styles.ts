// Class strings shared by buttons, links that look like buttons, and form controls (SPEC-design-v2.md).

const BUTTON =
  "press inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 py-2 text-center text-base font-bold leading-tight disabled:opacity-60";

const VARIANTS = {
  primary: "bg-brand text-on-brand hover:bg-brand-deep",
  caramel: "bg-caramel text-on-caramel hover:brightness-95",
  soft: "border-[1.5px] border-line bg-field text-ink hover:bg-tint",
  plain: "bg-transparent text-brand hover:bg-tint",
  danger: "bg-danger text-on-brand hover:brightness-90",
} as const;

export type ButtonVariant = keyof typeof VARIANTS;

export const buttonClass = (variant: ButtonVariant = "primary", extra = "") => `${BUTTON} ${VARIANTS[variant]} ${extra}`.trim();

/** A filter or tab: ink when chosen, an outlined light pill otherwise. */
export const chipClass = (active: boolean, extra = "") =>
  `press inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-[15px] font-bold ${
    active ? "bg-ink text-page" : "border-[1.5px] border-line bg-field text-ink"
  } ${extra}`.trim();

export const inputClass =
  "w-full min-h-12 rounded-2xl border-[1.5px] border-line bg-field px-4 py-3 text-base text-ink focus:border-brand focus:outline-none";

export const cardClass = "rounded-3xl bg-surface shadow-card";
