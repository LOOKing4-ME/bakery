import { env } from "./env";
import { appendOutbox } from "./outbox";

export type Email = { to: string; subject: string; text: string };

export interface EmailSender {
  send(email: Email): Promise<void>;
}

/** Keeps messages in memory; used by unit and integration tests. */
export class MemoryEmailSender implements EmailSender {
  readonly sent: Email[] = [];
  async send(email: Email) {
    this.sent.push(email);
  }
  clear() {
    this.sent.length = 0;
  }
}

/** Prints to the server console; used in development until a provider is chosen. */
export class ConsoleEmailSender implements EmailSender {
  async send({ to, subject, text }: Email) {
    console.info(`[email] to=${to} subject=${subject}\n${text}`);
  }
}

/** Writes to a JSON-lines file that Playwright reads (OUTBOX_DIR). */
export class FileEmailSender implements EmailSender {
  constructor(private readonly dir: string) {}
  async send(email: Email) {
    await appendOutbox(this.dir, "email", email);
  }
}

export const memoryEmail = new MemoryEmailSender();

export function emailSender(): EmailSender {
  const e = env();
  if (e.OUTBOX_DIR) return new FileEmailSender(e.OUTBOX_DIR);
  return e.EMAIL_DRIVER === "memory" ? memoryEmail : new ConsoleEmailSender();
}
