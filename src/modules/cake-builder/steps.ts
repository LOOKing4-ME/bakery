import { COLORS, type Kind, LIMITS } from "./catalog";
import { type CakeSelection, type ChoiceRow, gramsOf, quoteCake } from "./quote";

// The customer's seven steps (SPEC-cake-builder.md "Захиалагч"). Pure, so the rules are tested here.

export type StepId = "shape" | "tier" | "flavor" | "color" | "decoration" | "writing" | "photos";
export type Step = { id: StepId; name: string; title: string };
/** Steps with a short note of their own (SPEC: Амт, Өнгө, Чимэглэл; Бичиг keeps the general one). */
export const NOTE_STEPS = { flavor: "Амт", color: "Өнгө", decoration: "Чимэглэл", writing: "" } as const;
export type NoteStep = keyof typeof NOTE_STEPS;
export type Draft = { sel: CakeSelection; notes: Partial<Record<NoteStep, string>> };

/** The notes as one text for the тогооч, each under its step's name. */
export const notesText = (notes: Draft["notes"]) =>
  (Object.keys(NOTE_STEPS) as NoteStep[])
    .map((k) => [NOTE_STEPS[k], (notes[k] ?? "").trim()] as const)
    .filter(([, t]) => t)
    .map(([label, t]) => (label ? `${label}: ${t}` : t))
    .join("\n");

const ALL: Step[] = [
  { id: "shape", name: "Хэлбэр", title: "Хэлбэр, хэмжээгээ сонго" },
  { id: "tier", name: "Давхар", title: "Хэдэн давхар вэ?" },
  { id: "flavor", name: "Амт", title: "Амтаа сонго" },
  { id: "color", name: "Өнгө", title: "Өнгөө сонго" },
  { id: "decoration", name: "Чимэглэл", title: "Чимэглэлээ сонго" },
  { id: "writing", name: "Бичиг", title: "Бичиг, тайлбар нэмэх" },
  { id: "photos", name: "Зураг", title: "Жишээ зураг нэмэх" },
];

/** A bakery's ticked choices of one kind, in its order. */
export const optionsOf = (rows: ChoiceRow[], kind: Kind) => rows.filter((r) => r.kind === kind && r.active);

/** Whether this tier can go on a cake of this size. */
export const tierFits = (tier: Pick<ChoiceRow, "minGrams">, size: string) => tier.minGrams === null || gramsOf(size) >= tier.minGrams;

/**
 * The steps this bakery needs: one with a single choice is chosen for the customer and skipped, Чимэглэл skipped when
 * nothing is ticked. Бичиг stays for the note; without writing ticked it only asks for the note.
 */
export function visibleSteps(rows: ChoiceRow[]): Step[] {
  const n = (k: Kind) => optionsOf(rows, k).length;
  return ALL.filter((s) => {
    if (s.id === "shape") return n("shape") > 1 || n("size") > 1;
    if (s.id === "tier" || s.id === "flavor" || s.id === "color") return n(s.id) > 1;
    if (s.id === "decoration") return n("decoration") > 0;
    return true;
  }).map((s) => (s.id === "writing" && n("writing") === 0 ? { ...s, name: "Тайлбар", title: "Тогоочид хэлэх зүйл" } : s));
}

/** First choice of each kind, with the first tier that fits the first size. */
export function defaultDraft(rows: ChoiceRow[]): Draft {
  const first = (k: Kind) => optionsOf(rows, k)[0]?.key ?? "";
  const size = first("size");
  return {
    sel: {
      shape: first("shape"),
      size,
      tiers: optionsOf(rows, "tier").find((t) => tierFits(t, size))?.key ?? "",
      flavor: first("flavor"),
      color: first("color"),
      decorations: [],
      text: "",
    },
    notes: {},
  };
}

/** After a size change: keep the tier if it still fits, else the first that does. */
export function withSize(rows: ChoiceRow[], sel: CakeSelection, size: string): CakeSelection {
  const tiers = optionsOf(rows, "tier");
  const keep = tiers.find((t) => t.key === sel.tiers && tierFits(t, size));
  return { ...sel, size, tiers: keep?.key ?? tiers.find((t) => tierFits(t, size))?.key ?? sel.tiers };
}

/** A draft read back from the tab (sessionStorage): used only if this bakery can still price it. */
export function restoreDraft(rows: ChoiceRow[], saved: unknown): Draft {
  const fallback = defaultDraft(rows);
  if (!saved || typeof saved !== "object") return fallback;
  const d = saved as Partial<Draft>;
  const sel = d.sel;
  if (!sel || typeof sel !== "object" || !Array.isArray(sel.decorations)) return fallback;
  const clean: CakeSelection = {
    shape: String(sel.shape ?? ""),
    size: String(sel.size ?? ""),
    tiers: String(sel.tiers ?? ""),
    flavor: String(sel.flavor ?? ""),
    color: String(sel.color ?? ""),
    decorations: sel.decorations.map(String),
    text: String(sel.text ?? "").slice(0, LIMITS.writing),
    ...(sel.color === "custom" ? { customColor: String(sel.customColor ?? "") } : {}),
  };
  if (!quoteCake(rows, clean).ok) return fallback;
  const kept: Record<string, unknown> = d.notes && typeof d.notes === "object" ? d.notes : {};
  const notes: Draft["notes"] = {};
  for (const k of Object.keys(NOTE_STEPS) as NoteStep[]) {
    const t = kept[k];
    if (typeof t === "string" && t) notes[k] = t.slice(0, LIMITS.note);
  }
  return { sel: clean, notes };
}

/** The icing colour to draw: the catalog's, or the one the customer picked. */
export function icingOf(sel: CakeSelection): string {
  if (sel.color === "custom") return /^#[0-9a-f]{6}$/i.test(sel.customColor ?? "") ? sel.customColor! : COLORS.pink.hex;
  return COLORS[sel.color as keyof typeof COLORS]?.hex ?? COLORS.white.hex;
}

/**
 * Picking a tier the size cannot carry moves the cake up to the smallest ticked size that can, so the customer is never
 * stuck on a greyed-out choice. Null when no size is big enough.
 */
export function withTier(rows: ChoiceRow[], sel: CakeSelection, tier: string): CakeSelection | null {
  const row = optionsOf(rows, "tier").find((t) => t.key === tier);
  if (!row) return null;
  if (tierFits(row, sel.size)) return { ...sel, tiers: tier };
  const size = optionsOf(rows, "size")
    .filter((s) => tierFits(row, s.key))
    .sort((a, b) => gramsOf(a.key) - gramsOf(b.key))[0];
  return size ? { ...sel, size: size.key, tiers: tier } : null;
}
