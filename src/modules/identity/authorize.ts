import type { User } from "@prisma/client";

export type Role = "customer" | "baker" | "admin";

/** Roles are derived, never stored: everyone is a customer; bakery owners are bakers; isAdmin adds admin. */
export function deriveRoles(user: Pick<User, "isAdmin">, bakeryId: string | null): Role[] {
  const roles: Role[] = ["customer"];
  if (bakeryId) roles.push("baker");
  if (user.isAdmin) roles.push("admin");
  return roles;
}

export type AuthDecision = "ok" | "unauthenticated" | "forbidden";

/** Pure access decision, shared by page guards and server actions. */
export function authorize(user: { roles: Role[] } | null, role?: Role): AuthDecision {
  if (!user) return "unauthenticated";
  if (role && !user.roles.includes(role)) return "forbidden";
  return "ok";
}
