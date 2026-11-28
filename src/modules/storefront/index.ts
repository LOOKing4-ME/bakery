// Public interface of the storefront module. Other modules and app routes import only from here.
// Exception: the module's own client components import ./actions and ./labels directly.
export { DISTRICTS, DISTRICT_CODES, EVENT_TYPES } from "./labels";
export { getStorefrontProfile, type StorefrontSettings } from "./profile";
export { getBakeryForViewer, getPublicBakery, type PublicBakery } from "./public";
export { getPricingConfig, quoteCustomCake } from "./pricing";
export { computeQuote, type PricingConfig, type Quote, type QuoteError, type Selection } from "./quote";
export { PORTFOLIO_LIMIT, listPortfolio, portfolioEventTypes } from "./portfolio";
export { PRODUCT_LIMITS, getProduct, listProducts } from "./products";
export { getFulfillment, type Fulfillment } from "./fulfillment";
export {
  hiddenKeys as hiddenImageKeys,
  isImageHidden,
  listBakeryImages,
  setImageHidden,
  type BakeryImage,
  type ImageKind,
} from "./moderation";
export { PAGE_SIZE, discoveryHref, listBakeries, parseDiscovery, suggestBakeries, type BakeryCard, type DiscoveryFilter, type Suggestion } from "./discovery";
export { MAX_FEATURED, featurableBakeries, featuredForAdmin, listFeatured, type FeaturedGap, type FeaturedRow } from "./featured";
export {
  removeBrandImageAction,
  addPortfolioAction,
  addProductAction,
  addProductImagesAction,
  deleteProductAction,
  removeProductImageAction,
  saveFulfillmentAction,
  updateProductAction,
  deletePortfolioAction,
  pricingAction,
  saveIntroAction,
  updatePortfolioAction,
  uploadBrandImageAction,
  type SettingsState,
} from "./actions";
