import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";

/** Appends one JSON line to <dir>/<kind>.jsonl. Used only by E2E runs (see OUTBOX_DIR). */
export async function appendOutbox(dir: string, kind: "sms" | "email", entry: object): Promise<void> {
  await mkdir(dir, { recursive: true });
  await appendFile(path.join(dir, `${kind}.jsonl`), `${JSON.stringify({ ...entry, at: new Date().toISOString() })}\n`);
}
