import { z } from "zod";
import { type Result, err } from "@/lib/result";
// Plain-module imports (not the barrels): this file also runs in tests, outside Next.
import { type CreateOrderError, handoverInput, placeCustomOrder } from "@/modules/custom-order/create";
import { getOwnedBakery } from "@/modules/identity/bakery";
import { getStorefrontProfile } from "@/modules/storefront/profile";
import { getPublicBakery } from "@/modules/storefront/public";
import { LIMITS } from "./catalog";
import { gramsOf, innerOf, labelOf, quoteCake } from "./quote";
import { cakeReady, listChoices } from "./setup";
import { NOTE_STEPS, type NoteStep, icingOf, notesText } from "./steps";

/** The four hand-over windows of «Огноо, хүргэлт». */
export const SLOTS = ["10–12", "12–14", "14–16", "16–18"] as const;

/** What the order keeps about the cake: enough to list it and draw it still, even after the bakery changes its choices. */
export type CakeSnapshot = {
  shape: string;
  size: string;
  tiers: string;
  flavor: string;
  color: string;
  customColor?: string;
  decorations: string[];
  text: string;
  /** Labels in step order, as the customer saw them. */
  labels: { group: string; label: string }[];
  grams: number;
  inner: string;
  icing: string;
  slot: (typeof SLOTS)[number];
  note: string;
};

const cakeInput = handoverInput.extend({
  shape: z.string().max(60),
  size: z.string().max(60),
  tiers: z.string().max(60),
  flavor: z.string().max(60),
  color: z.string().max(60),
  customColor: z.string().max(7).optional(),
  decorations: z.array(z.string().max(60)).max(10).default([]),
  text: z.string().max(80).default(""),
  // One short note per step that has one (steps.ts NOTE_STEPS).
  cakeNotes: z
    .object(Object.fromEntries(Object.keys(NOTE_STEPS).map((k) => [k, z.string().trim().max(LIMITS.note).optional()])) as Record<NoteStep, z.ZodOptional<z.ZodString>>)
    .strict()
    .default({}),
  slot: z.enum(SLOTS),
});

/**
 * A request for a cake built in «Өөрийн торт бүтээх». The price comes again from this bakery's ticked choices (client
 * prices and names are never read); the order keeps the same estimate shape as before plus `cake`.
 */
export async function createCakeOrder(
  customerId: string,
  slug: string,
  input: unknown,
  images: Uint8Array[] = [],
  now: Date = new Date(),
): Promise<Result<{ code: string }, CreateOrderError>> {
  const parsed = cakeInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  const req = parsed.data;

  const bakery = await getPublicBakery(slug);
  if (!bakery) return err("NOT_FOUND");
  if ((await getOwnedBakery(customerId))?.id === bakery.id) return err("OWN_BAKERY");
  if (!(await cakeReady(bakery.id))) return err("NO_PRICING");

  const rows = (await listChoices(bakery.id)).filter((r) => r.active);
  const sel = { ...req, text: req.text.trim(), ...(req.color === "custom" ? {} : { customColor: undefined }) };
  const quote = quoteCake(rows, sel);
  if (!quote.ok) return err("INVALID_SELECTION");

  const row = (kind: string, key: string) => rows.find((r) => r.kind === kind && r.key === key)!;
  const flavor = row("flavor", sel.flavor);
  const cake: CakeSnapshot = {
    shape: sel.shape,
    size: sel.size,
    tiers: sel.tiers,
    flavor: sel.flavor,
    color: sel.color,
    ...(sel.customColor ? { customColor: sel.customColor } : {}),
    decorations: sel.decorations,
    text: sel.text,
    labels: [
      ...(["shape", "size", "tier", "flavor", "color"] as const).map((kind) => {
        const r = row(kind, kind === "tier" ? sel.tiers : sel[kind]);
        return { group: kind, label: labelOf(r) };
      }),
      ...sel.decorations.map((k) => ({ group: "decoration", label: labelOf(row("decoration", k)) })),
    ],
    grams: gramsOf(sel.size),
    inner: innerOf(flavor),
    icing: icingOf(sel),
    slot: req.slot,
    note: notesText(req.cakeNotes),
  };

  const { minLeadDays } = await getStorefrontProfile(bakery.id);
  return placeCustomOrder({ customerId, bakeryId: bakery.id, req, minLeadDays, estimate: { ...quote.value, cake }, what: `өөрийн торт, ${req.eventDate.toISOString().slice(0, 10)} ${req.slot}`, images, now });
}
