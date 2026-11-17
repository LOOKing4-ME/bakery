import "server-only";
import { cache } from "react";
import type { User } from "@prisma/client";
import { type Role, deriveRoles } from "./authorize";
import { validateSessionToken } from "./session";
import { readSessionToken, setSessionCookie } from "./session-cookie";

export type { Role };

export type SessionUser = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  roles: Role[];
  bakeryId: string | null;
};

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

/** The signed-in user for this request, or null. Cached per request. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = await readSessionToken();
  if (!token) return null;
  const session = await validateSessionToken(token);
  if (!session) return null;
  if (session.renewed) {
    // Cookies can only be written from actions and route handlers; during a page render this
    // throws and the cookie is refreshed on the next action instead. The DB expiry is already extended.
    await setSessionCookie(token, session.expiresAt).catch(() => {});
  }
  return toSessionUser(session.user, null);
});
