// Public interface of the cake-builder module. Server code imports only from here; client components import the
// database-free files directly (./catalog, ./quote, ./steps, ./look, ./actions), so the bundle never pulls in ./setup.
export { CATALOG, COLORS, DECORATIONS, FLAVORS, KIND_LABEL, LIMITS, OWN_PREFIX, SHAPES, SIZES, TIERS, type Kind } from "./catalog";
export { gramsOf, innerOf, labelOf, quoteCake, type CakeQuote, type CakeSelection, type ChoiceRow, type QuoteError, type QuoteLine } from "./quote";
export { cakeReady, listChoices, missingFor } from "./setup";
