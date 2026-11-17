import "server-only";
import { headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { type Role, authorize, authorizeBakeryOwner } from "./authorize";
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

/** Signed-in owner of `bakeryId`; otherwise /login (anonymous) or 403. */
export async function requireBakeryOwner(bakeryId: string): Promise<SessionUser> {
  const user = await getCurrentUser();
  const decision = authorizeBakeryOwner(user, bakeryId);
  if (decision === "unauthenticated") return loginRedirect();
  if (decision === "forbidden") forbidden();
  return user!;
}
