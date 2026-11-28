// Public interface of the cake-builder module. App routes import only from here (client components may import ./actions).
export { CATALOG, COLORS, DECORATIONS, FLAVORS, KIND_LABEL, LIMITS, OWN_PREFIX, SHAPES, SIZES, TIERS, type Kind } from "./catalog";
export { gramsOf, innerOf, labelOf, quoteCake, type CakeQuote, type CakeSelection, type ChoiceRow, type QuoteError, type QuoteLine } from "./quote";
export { cakeReady, listChoices, missingFor } from "./setup";
