import { type CreateOrderError, ORDER_LIMITS } from "./create";

/** What the customer reads when a custom request is refused (the calculator and «Өөрийн торт бүтээх»). */
export const MESSAGES: Record<CreateOrderError, string> = {
  INVALID_INPUT: `Мэдээллээ шалгана уу: огноо, авах арга, хаяг ${ORDER_LIMITS.address}, тайлбар ${ORDER_LIMITS.note} тэмдэгтээс ихгүй.`,
  NOT_FOUND: "Энэ бэйкери одоогоор захиалга авахгүй байна.",
  OWN_BAKERY: "Өөрийн бэйкериэс захиалах боломжгүй.",
  NO_PRICING: "Энэ бэйкери custom тортын үнэ оруулаагүй байна.",
  INVALID_SELECTION: "Сонголт өөрчлөгдсөн байна. Хуудсаа дахин ачаалаад сонгоно уу.",
  DATE_TOO_EARLY: "Энэ огноонд амжихгүй. Хамгийн эрт боломжтой өдрөөс хойш сонгоно уу.",
  DATE_TOO_LATE: "Нэг жилийн дотор огноо сонгоно уу.",
  PICKUP_UNAVAILABLE: "Энэ бэйкериэс очиж авах боломжгүй. Хүргэлт сонгоно уу.",
  DELIVERY_UNAVAILABLE: "Энэ бэйкери хүргэлт хийдэггүй. Очиж авах сонгоно уу.",
  DISTRICT_NOT_SERVED: "Сонгосон дүүрэгт хүргэлт хийдэггүй.",
  ADDRESS_REQUIRED: "Хүргэх хаягаа бичнэ үү.",
  TOO_MANY_IMAGES: `Загварын зураг ${ORDER_LIMITS.images}-аас ихгүй байна.`,
  RATE_LIMITED: "Хэт олон хүсэлт илгээлээ. Нэг цагийн дараа дахин оролдоно уу.",
  EMPTY: "Зураг хоосон байна.",
  TOO_LARGE: "Зураг бүр 5 MB-аас ихгүй байх ёстой.",
  NOT_AN_IMAGE: "Зөвхөн JPG, PNG эсвэл WebP зураг оруулна уу.",
  UNREADABLE: "Зургийг уншиж чадсангүй. Өөр файл оролдоно уу.",
};
