import type { District, EventType } from "@prisma/client";

export const DISTRICTS: Record<District, string> = {
  baganuur: "Багануур",
  bagakhangai: "Багахангай",
  bayangol: "Баянгол",
  bayanzurkh: "Баянзүрх",
  nalaikh: "Налайх",
  songinokhairkhan: "Сонгинохайрхан",
  sukhbaatar: "Сүхбаатар",
  khan_uul: "Хан-Уул",
  chingeltei: "Чингэлтэй",
};

export const EVENT_TYPES: Record<EventType, string> = {
  birthday: "Төрсөн өдөр",
  wedding: "Хурим",
  engagement: "Сүй тавих",
  kids: "Хүүхдийн баяр",
  corporate: "Корпорат",
  anniversary: "Ой",
  other: "Бусад",
};

export const DISTRICT_CODES = Object.keys(DISTRICTS) as District[];
export const EVENT_TYPE_CODES = Object.keys(EVENT_TYPES) as EventType[];
