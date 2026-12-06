import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/crypto";

export const SESSION_TTL_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const TTL_MS = SESSION_TTL_DAYS * DAY_MS;

/** `bakeryId` is the bakery the user owns, if any (drives the baker role). */
export type ValidatedSession = { user: User; bakeryId: string | null; expiresAt: Date; renewed: boolean };

/** Creates a session and returns the raw token for the cookie. Only its hash is stored. */
export async function createSession(userId: string, now = new Date()) {
  const token = randomToken();
  const expiresAt = new Date(now.getTime() + TTL_MS);
  await db.session.create({ data: { tokenHash: sha256(token), userId, expiresAt } });
  return { token, expiresAt };
}

/**
 * Looks up a session by its raw token. Expired sessions are deleted.
 * Sessions used in the second half of their lifetime are extended (sliding expiry);
 * `renewed` tells the caller to refresh the cookie.
 */
export async function validateSessionToken(token: string, now = new Date()): Promise<ValidatedSession | null> {
  const session = await db.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: { include: { bakery: { select: { id: true } } } } },
  });
  if (!session) return null;
  const { bakery, ...user } = session.user;
  const bakeryId = bakery?.id ?? null;

  if (session.expiresAt.getTime() <= now.getTime()) {
    await db.session.deleteMany({ where: { id: session.id } });
    return null;
  }

  if (session.expiresAt.getTime() - now.getTime() < TTL_MS / 2) {
    const expiresAt = new Date(now.getTime() + TTL_MS);
    await db.session.update({ where: { id: session.id }, data: { expiresAt } });
    return { user, bakeryId, expiresAt, renewed: true };
  }

  return { user, bakeryId, expiresAt: session.expiresAt, renewed: false };
}

export async function invalidateSession(token: string): Promise<void> {
  await db.session.deleteMany({ where: { tokenHash: sha256(token) } });
}

/** Ends every session of a user, e.g. after a password reset. `except` keeps the current one. */
export async function invalidateUserSessions(userId: string, opts: { except?: string } = {}): Promise<void> {
  await db.session.deleteMany({
    where: { userId, ...(opts.except ? { NOT: { tokenHash: sha256(opts.except) } } : {}) },
  });
}
