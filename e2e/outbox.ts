import { readFile } from "node:fs/promises";
import path from "node:path";

export const OUTBOX_DIR = path.resolve(".e2e-outbox");

type Entry = { to: string; text: string; subject?: string };

async function read(kind: "sms" | "email"): Promise<Entry[]> {
  try {
    const raw = await readFile(path.join(OUTBOX_DIR, `${kind}.jsonl`), "utf8");
    return raw.trim().split("\n").filter(Boolean).map((l) => JSON.parse(l) as Entry);
  } catch {
    return [];
  }
}

/** Waits for the newest message sent to `to` (the server writes asynchronously). */
export async function lastMessageTo(kind: "sms" | "email", to: string, timeoutMs = 5000): Promise<Entry> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const found = (await read(kind)).filter((e) => e.to === to).at(-1);
    if (found) return found;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`No ${kind} to ${to} within ${timeoutMs}ms`);
}
