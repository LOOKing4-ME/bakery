// Public interface of the bakery-admin module. App routes import only from here.
// Exception: the module's own client components import ./actions directly.
export { listActions } from "./decisions";
export {
  approveAction,
  featuredAction,
  setImageHiddenAction,
  suspendAction,
  unsuspendAction,
  type AdminState,
} from "./actions";
