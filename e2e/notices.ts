import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

// In-app notifications in the test database (.env.test), for checking what a user was told. SMS is only for OTP now
// (SPEC-notifications.md); everything else used to be read from the SMS outbox.

function testDatabaseUrl(): string {
  const line = readFileSync(".env.test", "utf8").split(/\r?\n/).find((l) => l.startsWith("DATABASE_URL="));
  if (!line) throw new Error("DATABASE_URL missing from .env.test");
  return line.slice("DATABASE_URL=".length).replace(/^"|"$/g, "");
}

let client: PrismaClient | undefined;
const db = () => (client ??= new PrismaClient({ datasourceUrl: testDatabaseUrl() }));

export type Notice = { text: string; href: string };

/** Waits for the newest notification of the user with phone `e164` (written after the action commits). */
export async function lastNotification(e164: string, timeoutMs = 5000): Promise<Notice> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const n = await db().notification.findFirst({
      where: { user: { phone: e164 } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { text: true, href: true },
    });
    if (n) return n;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`No notification for ${e164} within ${timeoutMs}ms`);
}
