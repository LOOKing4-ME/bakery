// Public interface of the custom-order module. Other modules and app routes import only from here.
export { isOrderCode, normalizeOrderCode } from "./code";
export { isOpen, OPEN_STATUSES, PAID_STATUSES, CLOSED_STATUSES, transition, type Actor, type Command, type Transition, type TransitionError } from "./state";
export { balanceFor, chatOpen, depositFor, DEPOSIT_WINDOW_HOURS, earliestDate, isDue, ubToday } from "./rules";
export { ORDER_LIMITS, createCustomOrder, type CreateOrderError } from "./create";
export { canViewOrderImage, loadOrderFor, roleIn, type OrderDetail, type OrderRole, type Viewer } from "./access";
export { listCustomerOrders, type CustomerOrderRow } from "./queries";
export { BAKER_STATUS, CUSTOMER_STATUS, customerStatus, EVENT_LABEL, eventLabel } from "./labels";
export { activeFirst, customerAction, isDone, orderProgress, statusTone, type CustomerAction } from "./progress";
export {
  bakeryOrderCounts,
  declineOrder,
  INBOX_TABS,
  listBakeryOrders,
  QUOTE_LIMITS,
  sendQuote,
  type BakerOrderError,
  type BakerOrderRow,
  type InboxTab,
} from "./baker";
export { acceptQuote, cancelOrder, type CustomerOrderError } from "./customer";
export {
  acceptProducts,
  createProductOrder,
  PRODUCT_ORDER_LIMITS,
  type AcceptProductsError,
  type CreateProductOrderError,
} from "./products";
export {
  CHAT_LIMITS,
  postMessage,
  readThread,
  unreadByOrder,
  unreadTotal,
  type ChatError,
  type ChatMessage,
} from "./chat";
