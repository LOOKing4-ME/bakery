import type { OrderKind, OrderStatus } from "@prisma/client";

/** Status as the customer reads it. */
export const CUSTOMER_STATUS: Record<OrderStatus, string> = {
  requested: "Үнийн санал хүлээж байна",
  quoted: "Үнийн санал ирсэн",
  awaiting_deposit: "Урьдчилгаа хүлээж байна",
  in_progress: "Урьдчилгаа төлөгдсөн — хийж байна",
  awaiting_balance: "Бэлэн — үлдэгдлээ төлнө үү",
  ready: "Бэлэн — авахад бэлэн",
  handed_over: "Хүлээлгэж өгсөн",
  declined: "Татгалзсан",
  cancelled: "Цуцалсан",
  expired: "Хугацаа дууссан",
};

/** One line per history event: what changed, in plain words. */
export const EVENT_LABEL: Record<OrderStatus, string> = {
  requested: "Хүсэлт илгээсэн",
  quoted: "Үнийн санал илгээсэн",
  awaiting_deposit: "Зөвшөөрсөн — урьдчилгаа хүлээж байна",
  in_progress: "Урьдчилгаа төлөгдсөн",
  awaiting_balance: "Тогооч бэлэн болгосон — үлдэгдэл хүлээж байна",
  ready: "Үлдэгдэл төлөгдсөн",
  handed_over: "Хүлээлгэж өгсөн",
  declined: "Тогооч татгалзсан",
  cancelled: "Цуцалсан",
  expired: "Хугацаа дууссан",
};

/** Tailwind classes for the status badge. */
export const STATUS_TONE: Record<OrderStatus, string> = {
  requested: "bg-sky-100 text-sky-800",
  quoted: "bg-amber-100 text-amber-900",
  awaiting_deposit: "bg-emerald-100 text-emerald-800",
  in_progress: "bg-violet-100 text-violet-800",
  awaiting_balance: "bg-amber-100 text-amber-900",
  ready: "bg-emerald-100 text-emerald-800",
  handed_over: "bg-teal-100 text-teal-800",
  declined: "bg-stone-200 text-stone-700",
  cancelled: "bg-stone-200 text-stone-700",
  expired: "bg-stone-200 text-stone-700",
};

/** Status as the тогооч reads it (inbox). */
export const BAKER_STATUS: Record<OrderStatus, string> = {
  requested: "Шинэ",
  quoted: "Санал илгээсэн",
  awaiting_deposit: "Урьдчилгаа хүлээж буй",
  in_progress: "Хийж байна",
  awaiting_balance: "Үлдэгдэл хүлээж буй",
  ready: "Бэлэн",
  handed_over: "Хүлээлгэж өгсөн",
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
  // No balance left (100% deposit): the тогооч's "ready" goes straight to ready.
  if (e.from === "in_progress" && e.to === "ready") return "Тогооч бэлэн болгосон";
  return EVENT_LABEL[e.to];
};
