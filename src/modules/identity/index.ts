// Public interface of the identity module. Other modules and app routes import only from here.
// Exception: the module's own client form components import ./actions directly, because this
// barrel also exports server-only code that must not reach the client bundle.
export { getCurrentUser, type Role, type SessionUser } from "./current-user";
export { requireBakeryOwner, requireRole, requireUser } from "./guards";
export { getOwnedBakery } from "./bakery";
export {
  forgotPasswordAction,
  loginAction,
  logoutAction,
  openBakeryAction,
  registerAction,
  type ForgotState,
  type LoginState,
  type OpenBakeryState,
  type RegisterState,
} from "./actions";
