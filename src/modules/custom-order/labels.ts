import type { OrderKind, OrderStatus } from "@prisma/client";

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

/** Status as the тогооч reads it (inbox). */
export const BAKER_STATUS: Record<OrderStatus, string> = {
  requested: "Шинэ",
  quoted: "Санал илгээсэн",
  awaiting_deposit: "Урьдчилгаа хүлээж буй",
  declined: "Татгалзсан",
  cancelled: "Хэрэглэгч цуцалсан",
  expired: "Хугацаа дууссан",
};

/** A history line; a re-quote is a quoted → quoted event. */
/** A product order has no quote round: the тогооч takes it. */
export const customerStatus = (status: OrderStatus, kind: OrderKind = "custom") =>
  kind === "products" && status === "requested" ? "Тогооч хүлээж авахыг хүлээж байна" : CUSTOMER_STATUS[status];

export const eventLabel = (e: { from: OrderStatus | null; to: OrderStatus }, kind: OrderKind = "custom") => {
  if (e.from === "quoted" && e.to === "quoted") return "Үнийн санал шинэчилсэн";
  if (kind === "products" && e.to === "awaiting_deposit") return "Тогооч хүлээж авсан — урьдчилгаа хүлээж байна";
  if (kind === "products" && e.to === "requested") return "Захиалга илгээсэн";
  return EVENT_LABEL[e.to];
};
