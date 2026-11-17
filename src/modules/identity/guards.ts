import "server-only";
import { headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { type Role, authorize } from "./authorize";
import { type SessionUser, getCurrentUser } from "./current-user";
import { safeNextPath } from "./request";

async function loginRedirect(): Promise<never> {
  // Set by middleware so the user returns to the page they asked for.
  const path = safeNextPath((await headers()).get("x-pathname"), "");
  redirect(path ? `/login?next=${encodeURIComponent(path)}` : "/login");
}

/** Signed-in user, or redirect to /login. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (authorize(user) !== "ok") return loginRedirect();
  return user!;
}

/** Signed-in user holding `role`; otherwise /login (anonymous) or 403 (signed in). */
export async function requireRole(role: Role): Promise<SessionUser> {
  const user = await getCurrentUser();
  const decision = authorize(user, role);
  if (decision === "unauthenticated") return loginRedirect();
  if (decision === "forbidden") forbidden();
  return user!;
}
