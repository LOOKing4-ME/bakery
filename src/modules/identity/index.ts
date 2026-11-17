// Public interface of the identity module. Other modules and app routes import only from here.
// Exception: the module's own client form components import ./actions directly, because this
// barrel also exports server-only code that must not reach the client bundle.
export { getCurrentUser, type Role, type SessionUser } from "./current-user";
export { requireBakeryOwner, requireRole, requireUser } from "./guards";
export { getOwnedBakery } from "./bakery";
export { isProfileComplete } from "./bakery-profile";
/** Spec boundary: only the payments module may call this. */
export { getBakeryPayoutAccount, type PayoutAccount } from "./payout-account";
export { BANKS, type BankCode, type LegalType } from "./legal";
export {
  forgotPasswordAction,
  loginAction,
  logoutAction,
  openBakeryAction,
  registerAction,
  saveProfileAction,
  type ForgotState,
  type LoginState,
  type OpenBakeryState,
  type ProfileState,
  type RegisterState,
} from "./actions";
