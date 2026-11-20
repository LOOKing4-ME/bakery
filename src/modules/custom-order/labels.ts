import type { OrderStatus } from "@prisma/client";

/** Status as the customer reads it. */
export const CUSTOMER_STATUS: Record<OrderStatus, string> = {
  requested: "Үнийн санал хүлээж байна",
  quoted: "Үнийн санал ирсэн",
  awaiting_deposit: "Урьдчилгаа хүлээж байна",
  declined: "Татгалзсан",
  cancelled: "Цуцалсан",
  expired: "Хугацаа дууссан",
};

/** One line per history event: what changed, in plain words. */
export const EVENT_LABEL: Record<OrderStatus, string> = {
  requested: "Хүсэлт илгээсэн",
  quoted: "Үнийн санал илгээсэн",
  awaiting_deposit: "Зөвшөөрсөн — урьдчилгаа хүлээж байна",
  declined: "Тогооч татгалзсан",
  cancelled: "Цуцалсан",
  expired: "Хугацаа дууссан",
};

/** Tailwind classes for the status badge. */
export const STATUS_TONE: Record<OrderStatus, string> = {
  requested: "bg-sky-100 text-sky-800",
  quoted: "bg-amber-100 text-amber-900",
  awaiting_deposit: "bg-emerald-100 text-emerald-800",
  declined: "bg-stone-200 text-stone-700",
  cancelled: "bg-stone-200 text-stone-700",
  expired: "bg-stone-200 text-stone-700",
};
