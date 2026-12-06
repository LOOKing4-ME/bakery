# Implementation Plan: notifications (delta)

Source spec: [SPEC-notifications.md](../../SPEC-notifications.md) · Module map: [CAPABILITY-MAP.md](../../CAPABILITY-MAP.md)
Payments-ийн P5 ба P6-ын хооронд хийнэ ([payments plan](../payments/plan.md)). Статус: approved (2026-11-22)

## Overview
OTP-оос бусад бүх SMS-ийг аппын мэдэгдэл болгоно. Эхлээд `notifications` модуль ба өгөгдөл, дараа нь одоогийн бүх
илгээгчийг (custom-order, payments, bakery-admin) шилжүүлж, сүүлд доод цэс + `/notifications` UI ба E2E.

## Architecture Decisions
1. **Нэг шилжүүлэх цэг.** `identity/notices.ts`-ийн 4 функц `src/modules/notifications/notify.ts` руу шилжиж, `href` нэмэгдэнэ.
   `identity`-д зөвхөн OTP-ийн SMS үлдэнэ. Дуудагч бүрийн импорт ба `href` л өөрчлөгдөнө, текст хэвээр.
2. **`href` шалгалт бичихдээ ч, шилжихдээ ч.** `isInternalPath(href)`: `/`-ээр эхэлсэн, `//` болон `/\` биш, хяналтын тэмдэгтгүй.
   `/notifications/<id>` route зөвхөн эзэнд, зөвхөн дотоод зам руу redirect.
3. **Уншсан = `readAt`.** `updateMany where { id, userId, readAt: null }` — давхар дарахад асуудалгүй.
4. **Доод цэс root layout-д**, server component: хэрэглэгч ба уншаагүй тоог серверт уншина; идэвхтэй товчийг жижиг client
   component `usePathname()`-ээр тодруулна. Шинэ dependency-гүй (inline SVG).
5. **E2E-д** `lastNotification(e164)` helper (`e2e/db.ts`-ээр DB-ээс) — `lastMessageTo("sms")`-ийг OTP-оос бусад газарт солино.

## Task List
Дэлгэрэнгүй: [todo.md](todo.md)
- [x] N1: `Notification` загвар, `notifications` модуль (notify, жагсаалт, тоо, уншсан болгох, `href` шалгалт)
- [x] N2: Бүх илгээгчийг шилжүүлэх (custom-order, payments, bakery-admin), SMS зөвхөн OTP; unit тестүүдийг шинэчлэх
- [x] N3: Доод цэс (Нүүр · Мэдэгдэл · Захиалга · Профайл), `/notifications`, `/notifications/<id>`
- [x] N4: E2E (helper, хуучин SMS шалгалтуудыг солих, шинэ spec), coverage ≥ 85%

### Checkpoint: Complete — SPEC-notifications Success Criteria 1–7 хангагдсан (2026-11-23), хэрэглэгч баталсан

## Risks and Mitigations
| Risk | Impact | Mitigation |
|---|---|---|
| Open redirect `/notifications/<id>`-ээр | High | `href`-ийг бичих ба шилжих үед шалгах; тест: `//evil`, `https://`, `/\evil` |
| Аль нэг илгээгч SMS-ээр үлдэх | Med | `smsSender` зөвхөн `otp.ts`-д импортлогдсоныг шалгах тест (grep) |
| Доод цэс контентыг халхлах | Med | `body`-д доод зай; 375px E2E-д сүүлийн товч харагдах эсэх |
| Root layout бүх хуудсанд DB асуулга нэмэх | Low | Нэвтэрсэн үед л нэг `count` (индекстэй) |
