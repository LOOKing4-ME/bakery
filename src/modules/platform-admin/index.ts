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
