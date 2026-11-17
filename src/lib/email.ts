import { env } from "./env";

export type Email = { to: string; subject: string; text: string };

export interface EmailSender {
  send(email: Email): Promise<void>;
}

/** Keeps messages in memory; used by tests and E2E. */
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

export const memoryEmail = new MemoryEmailSender();

export function emailSender(): EmailSender {
  return env().EMAIL_DRIVER === "memory" ? memoryEmail : new ConsoleEmailSender();
}
