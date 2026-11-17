import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { sha256 } from "@/lib/crypto";
import { resetDatabase } from "../../../test/db";
import { createEmailUser } from "../../../test/factories";
import {
  SESSION_TTL_DAYS,
  createSession,
  invalidateSession,
  invalidateUserSessions,
  validateSessionToken,
} from "./session";

const DAY = 24 * 60 * 60 * 1000;
const t0 = new Date("2026-11-18T10:00:00Z");
const after = (days: number) => new Date(t0.getTime() + days * DAY);

describe("sessions", () => {
  beforeEach(resetDatabase);

  it("stores only a hash of the token", async () => {
    const { user } = await createEmailUser();
    const { token, expiresAt } = await createSession(user.id, t0);
    const row = await db.session.findFirstOrThrow();
    expect(row.tokenHash).toBe(sha256(token));
    expect(row.tokenHash).not.toBe(token);
    expect(expiresAt).toEqual(after(SESSION_TTL_DAYS));
  });

  it("validates a live token and returns the user", async () => {
    const { user } = await createEmailUser();
    const { token } = await createSession(user.id, t0);
    const result = await validateSessionToken(token, after(1));
    expect(result?.user.id).toBe(user.id);
  });

  it("rejects unknown tokens", async () => {
    expect(await validateSessionToken("nope", t0)).toBeNull();
  });

  it("rejects and deletes expired sessions", async () => {
    const { user } = await createEmailUser();
    const { token } = await createSession(user.id, t0);
    expect(await validateSessionToken(token, after(SESSION_TTL_DAYS + 1))).toBeNull();
    expect(await db.session.count()).toBe(0);
  });

  it("extends a session used in its second half", async () => {
    const { user } = await createEmailUser();
    const { token } = await createSession(user.id, t0);
    const result = await validateSessionToken(token, after(20));
    expect(result?.renewed).toBe(true);
    expect(result?.expiresAt).toEqual(after(20 + SESSION_TTL_DAYS));
    expect((await validateSessionToken(token, after(21)))?.renewed).toBe(false);
  });

  it("invalidates one session", async () => {
    const { user } = await createEmailUser();
    const a = await createSession(user.id, t0);
    const b = await createSession(user.id, t0);
    await invalidateSession(a.token);
    expect(await validateSessionToken(a.token, t0)).toBeNull();
    expect(await validateSessionToken(b.token, t0)).not.toBeNull();
  });

  it("invalidates all sessions of a user, optionally keeping one", async () => {
    const { user } = await createEmailUser();
    const a = await createSession(user.id, t0);
    const b = await createSession(user.id, t0);
    await invalidateUserSessions(user.id, { except: b.token });
    expect(await validateSessionToken(a.token, t0)).toBeNull();
    expect(await validateSessionToken(b.token, t0)).not.toBeNull();
    await invalidateUserSessions(user.id);
    expect(await db.session.count()).toBe(0);
  });
});
