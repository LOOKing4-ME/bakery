import type { OrderStatus } from "@prisma/client";
import { DEPOSIT_PERCENT } from "@/modules/storefront/fulfillment";

export const DEPOSIT_WINDOW_HOURS = 24;
export const CHAT_GRACE_DAYS = 7;
const DAY_MS = 86_400_000;
const OPEN: readonly OrderStatus[] = ["requested", "quoted", "awaiting_deposit"];
/** Paid and not yet handed over: never expires, chat stays writable. */
const PAID: readonly OrderStatus[] = ["in_progress", "awaiting_balance", "ready"];

/** ⌈total × percent / 100⌉ in whole tögrög. */
export function depositFor(total: number, percent: number): number {
  if (!Number.isInteger(total) || total < 0) throw new Error("total must be a non-negative integer");
  if (!Number.isInteger(percent) || percent < DEPOSIT_PERCENT.min || percent > DEPOSIT_PERCENT.max)
    throw new Error("deposit percent out of range");
  return Math.ceil((total * percent) / 100);
}

export const balanceFor = (total: number, percent: number) => total - depositFor(total, percent);

const ubDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ulaanbaatar", year: "numeric", month: "2-digit", day: "2-digit" });

/** Today's calendar day in Ulaanbaatar, as a UTC-midnight Date (how Prisma stores `@db.Date`). */
export function ubToday(now: Date): Date {
  return new Date(`${ubDay.format(now)}T00:00:00Z`);
}

/** The first event date a customer may pick: UB today + lead days. */
export function earliestDate(now: Date, leadDays: number): Date {
  return new Date(ubToday(now).getTime() + leadDays * DAY_MS);
}

/** An open order expires once its event day has passed in UB, or when the deposit window ends. */
export function isDue(order: { status: OrderStatus; eventDate: Date; depositDueAt: Date | null }, now: Date): boolean {
  if (!OPEN.includes(order.status)) return false;
  if (order.eventDate.getTime() < ubToday(now).getTime()) return true;
  return order.status === "awaiting_deposit" && order.depositDueAt !== null && order.depositDueAt.getTime() <= now.getTime();
}

/** Chat is writable while the order is open and for 7 days after it closes. */
export function chatOpen(order: { status: OrderStatus; closedAt: Date | null }, now: Date): boolean {
  if (OPEN.includes(order.status) || PAID.includes(order.status)) return true;
  if (!order.closedAt) return false;
  return now.getTime() < order.closedAt.getTime() + CHAT_GRACE_DAYS * DAY_MS;
}
