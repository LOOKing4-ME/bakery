import { db } from "./db";

/**
 * Claims `key` for `seconds` if it is free (sliding, atomic). Returns false while a previous claim is active.
 * Unlike the fixed-window rate limiter, two claims can never land closer than `seconds` apart.
 */
export async function claimCooldown(key: string, seconds: number, now: Date = new Date()): Promise<boolean> {
  const until = new Date(now.getTime() + seconds * 1000);
  const rows = await db.$queryRaw<{ key: string }[]>`
    INSERT INTO "Cooldown" ("key", "until") VALUES (${key}, ${until})
    ON CONFLICT ("key") DO UPDATE SET "until" = EXCLUDED."until" WHERE "Cooldown"."until" <= ${now}
    RETURNING "key"`;
  return rows.length === 1;
}
