import "server-only";
import { cache } from "react";
import { type SessionUser, toSessionUser } from "./authorize";
import { validateSessionToken } from "./session";
import { readSessionToken, setSessionCookie } from "./session-cookie";

export type { Role, SessionUser } from "./authorize";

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
  return toSessionUser(session.user, session.bakeryId);
});
