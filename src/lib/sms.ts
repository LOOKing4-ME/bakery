import { env } from "./env";
import { appendOutbox } from "./outbox";

export interface SmsSender {
  send(to: string, text: string): Promise<void>;
}

export type SentSms = { to: string; text: string };

/** Keeps messages in memory; used by unit and integration tests. */
export class MemorySmsSender implements SmsSender {
  readonly sent: SentSms[] = [];
  async send(to: string, text: string) {
    this.sent.push({ to, text });
  }
  clear() {
    this.sent.length = 0;
  }
}

/** Prints to the server console; used in development until a provider is chosen. */
export class ConsoleSmsSender implements SmsSender {
  async send(to: string, text: string) {
    console.info(`[sms] to=${to} ${text}`);
  }
}

/** Writes to a JSON-lines file that Playwright reads (OUTBOX_DIR). */
export class FileSmsSender implements SmsSender {
  constructor(private readonly dir: string) {}
  async send(to: string, text: string) {
    await appendOutbox(this.dir, "sms", { to, text });
  }
}

export const memorySms = new MemorySmsSender();

export function smsSender(): SmsSender {
  const e = env();
  if (e.OUTBOX_DIR) return new FileSmsSender(e.OUTBOX_DIR);
  return e.SMS_DRIVER === "memory" ? memorySms : new ConsoleSmsSender();
}
