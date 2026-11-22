// Public interface of the platform-admin module (SPEC-platform-admin.md). App routes import only from here (or ./actions).
export {
  DISPUTE_LIMITS,
  disputeFor,
  disputeWindowOpen,
  openDispute,
  resolveDispute,
  type Admin,
  type OpenDisputeError,
  type ResolveError,
} from "./disputes";
export { disputeDetail, listDisputes, type DisputeRow } from "./disputes";
export { listOpenRefunds, recordManualRefund, retryRefund, type OpenRefund, type RefundActionError } from "./refunds";
export { ADMIN_ORDERS_PER_PAGE, listOrdersForAdmin, orderForAdmin, type AdminOrderRow } from "./orders";
