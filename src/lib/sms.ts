import { env } from "./env";

export interface SmsSender {
  send(to: string, text: string): Promise<void>;
}

export type SentSms = { to: string; text: string };

/** Keeps messages in memory; used by tests and E2E. */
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

export const memorySms = new MemorySmsSender();

export function smsSender(): SmsSender {
  return env().SMS_DRIVER === "memory" ? memorySms : new ConsoleSmsSender();
}
