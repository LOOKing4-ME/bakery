// What the app can draw and price (SPEC-cake-builder.md). Keys are stored on bakeries' choices and in orders: never rename
// or remove one; add new ones at the end. A тогооч ticks which of these they make and sets prices (CakeChoice rows).

export type Kind = "shape" | "size" | "tier" | "flavor" | "color" | "decoration" | "writing";

export const SHAPES = {
  round: { label: "Дугуй" },
  heart: { label: "Зүрх" },
  square: { label: "Дөрвөлжин" },
} as const;

/** Weight in grams, and about how many people it feeds. */
export const SIZES = {
  "1kg": { label: "1 кг", grams: 1000, serves: "6–8" },
  "1_5kg": { label: "1.5 кг", grams: 1500, serves: "10–12" },
  "2kg": { label: "2 кг", grams: 2000, serves: "14–16" },
  "3kg": { label: "3 кг", grams: 3000, serves: "20–24" },
  "4kg": { label: "4 кг", grams: 4000, serves: "28–32" },
  "5kg": { label: "5 кг", grams: 5000, serves: "35–40" },
  "6kg": { label: "6 кг", grams: 6000, serves: "42–48" },
  "8kg": { label: "8 кг", grams: 8000, serves: "56–64" },
} as const;

export const TIERS = {
  "1": { label: "1 давхар", count: 1 },
  "2": { label: "2 давхар", count: 2 },
  "3": { label: "3 давхар", count: 3 },
  "4": { label: "4 давхар", count: 4 },
  "5": { label: "5 давхар", count: 5 },
} as const;

/** `inner`: the sponge's colour in the cut, for the 3D view. */
export const FLAVORS = {
  vanilla: { label: "Ваниль", inner: "#f3dfae" },
  chocolate: { label: "Шоколад", inner: "#6b3a22" },
  red_velvet: { label: "Улаан хилэн", inner: "#a3243a" },
  strawberry: { label: "Гүзээлзгэнэ", inner: "#f2a7b5" },
  caramel: { label: "Карамель", inner: "#c98a3d" },
  oreo: { label: "Орео", inner: "#3b3433" },
  lemon: { label: "Нимбэг", inner: "#f4e27a" },
  fruit: { label: "Жимс", inner: "#f6c9a8" },
} as const;

/** The icing. "custom": the customer names a colour and the тогооч confirms it in the quote. */
export const COLORS = {
  white: { label: "Цагаан", hex: "#fbf7f2" },
  sand: { label: "Элсэн", hex: "#ead6b8" },
  pink: { label: "Ягаан", hex: "#f4b6c6" },
  maroon: { label: "Хүрэн улаан", hex: "#8e1b2c" },
  yellow: { label: "Шар", hex: "#f7dc7e" },
  green: { label: "Ногоон", hex: "#b9d8a6" },
  blue: { label: "Цэнхэр", hex: "#a9cbe8" },
  chocolate: { label: "Шоколад", hex: "#5a3424" },
  custom: { label: "Дурын өнгө", hex: null },
} as const;

/** Several may be chosen; their prices add up. */
export const DECORATIONS = {
  fruit: { label: "Жимс" },
  flower: { label: "Цэцэг" },
  macaron: { label: "Макарон" },
  drip: { label: "Шоколад дусаал" },
  pearl: { label: "Сувд" },
  candle: { label: "Лаа" },
} as const;

export const WRITING = { text: { label: "Тортон дээрх бичиг" } } as const;

export const CATALOG: Record<Kind, Record<string, { label: string }>> = {
  shape: SHAPES,
  size: SIZES,
  tier: TIERS,
  flavor: FLAVORS,
  color: COLORS,
  decoration: DECORATIONS,
  writing: WRITING,
};

/** Step and group names, in the order the customer meets them. */
export const KIND_LABEL: Record<Kind, string> = {
  shape: "Хэлбэр",
  size: "Хэмжээ",
  tier: "Давхар",
  flavor: "Амт",
  color: "Өнгө",
  decoration: "Чимэглэл",
  writing: "Бичиг",
};

export const LIMITS = { writing: 20, ownFlavors: 10, ownFlavorName: 40, note: 200, price: 10_000_000 } as const;

/** A тогооч's own flavour (not in the catalog) is stored with this key prefix. */
export const OWN_PREFIX = "own:";

export const isCatalogKey = (kind: Kind, key: string) => Object.hasOwn(CATALOG[kind], key);
