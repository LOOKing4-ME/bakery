import type { User } from "@prisma/client";

export type Role = "customer" | "baker" | "admin";

export type SessionUser = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  roles: Role[];
  bakeryId: string | null;
};

/** Roles are derived, never stored: everyone is a customer; bakery owners are bakers; isAdmin adds admin. */
export function deriveRoles(user: Pick<User, "isAdmin">, bakeryId: string | null): Role[] {
  const roles: Role[] = ["customer"];
  if (bakeryId) roles.push("baker");
  if (user.isAdmin) roles.push("admin");
  return roles;
}

export function toSessionUser(user: User, bakeryId: string | null): SessionUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    roles: deriveRoles(user, bakeryId),
    bakeryId,
  };
}

export type AuthDecision = "ok" | "unauthenticated" | "forbidden";

/** Pure access decision, shared by page guards and server actions. */
export function authorize(user: { roles: Role[] } | null, role?: Role): AuthDecision {
  if (!user) return "unauthenticated";
  if (role && !user.roles.includes(role)) return "forbidden";
  return "ok";
}

/** Only the owner may act on a bakery (admins use the CLI in V1). */
export function authorizeBakeryOwner(user: { bakeryId: string | null } | null, bakeryId: string): AuthDecision {
  if (!user) return "unauthenticated";
  return user.bakeryId !== null && user.bakeryId === bakeryId ? "ok" : "forbidden";
}
