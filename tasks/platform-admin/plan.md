# Implementation Plan: platform-admin (V1)

Source spec: [SPEC-platform-admin.md](../../SPEC-platform-admin.md) · Module map: [CAPABILITY-MAP.md](../../CAPABILITY-MAP.md)
Өмнөх модулиуд: [identity](../identity/plan.md), [storefront](../storefront/plan.md), [bakery-admin](../bakery-admin/plan.md),
[custom-order](../custom-order/plan.md), [notifications](../notifications/plan.md), [payments](../payments/plan.md), [reviews](../reviews/plan.md) (дууссан)
Статус: approved (2026-11-23)

## Overview
Захиалагч хүлээлгэж өгснөөс хойш 48 цагийн дотор маргаан нээж, тэр захиалгын мөнгө тогтоогдоно; админ бүтэн / хэсэгчлэн буцаах
эсвэл татгалзана. Амжилтгүй ба хэсэгчилсэн буцаалтыг админ дахин оролдох эсвэл гараар бүртгэнэ. Админ захиалгыг кодоор хайж харна;
чат ба хувийн зургийг зөвхөн маргаантайд. Эхлээд өгөгдөл ба мөнгө тогтоох дүрэм, дараа нь маргааны урсгал, буцаалт, захиалга харах, E2E.

## Architecture Decisions
1. **Маргаан захиалгын төлөвийг өөрчлөхгүй.** `Dispute` тусдаа (`orderId @unique`); захиалга `handed_over` хэвээр.
2. **Мөнгө тогтоох payments-ийн ledger дээр.** `bakeryBalance`-ийн `OrderState`-д `disputed` нэмэгдэнэ: нээлттэй маргаантай
   захиалга 48 цаг өнгөрсөн ч held. Payments-ийн одоогийн тест хэвээр ногоон.
3. **Шийдвэр нэг транзакцид, payments-ийн lock-тэй.** `Dispute` шинэчлэх, `Refund` (бүтэн: `pending` → QPay; хэсэгчилсэн: `manual`),
   ledger-ийн сөрөг мөр, `AdminAction` — `invoice:<orderId>` advisory lock дор; `updateMany where status=open` тул нэг л шийдвэр.
   QPay дуудлага commit-ийн дараа (`sendRefunds`).
4. **Хэсэгчилсэн дүнг төлбөрүүдэд хуваарилах:** үлдэгдлийн төлбөрөөс эхэлж, дараа нь урьдчилгаа (Refund бүр нэг Payment-тэй холбоотой).
5. **Админы хувийн өгөгдөлд хандалт маргаанаар хязгаарлагдана.** `canViewOrderImage` админд зөвхөн маргаантай захиалгад;
   `/admin/orders/<code>`-ийн чат зөвхөн маргаантайд, харах бүрт `AdminAction(view_order_chat)`.
6. **Админы бүх зам `requireRole("admin")`** (layout ба хуудас бүр; action бүр).

## Task List
Дэлгэрэнгүй: [tasks/todo.md](todo.md)
- [x] A1: Загварууд (`Dispute`, `RefundStatus.manual`, `Refund.bankRef/disputeId`, `AdminActionType`); маргаантай мөнгө held; хувийн зургийн дүрэм
- [x] A2: Маргаан нээх (захиалагч) ба шийдэх (админ) — модуль, мэдэгдэл; захиалгын хуудсанд маргааны хэсэг
- [x] A3: `/admin/disputes` (жагсаалт, дэлгэрэнгүй чат/зурагтай, шийдвэр) ба `/admin/refunds` (дахин оролдох, гараар бүртгэх)
- [x] A4: `/admin/orders` (хайх, дэлгэрэнгүй); админы цэс
- [x] A5: E2E + `platform-admin` coverage ≥ 90%

### Checkpoint: Complete — SPEC-platform-admin Success Criteria 1–7 хангагдсан (2026-11-23), хэрэглэгч баталсан

## Risks and Mitigations
| Risk | Impact | Mitigation |
|---|---|---|
| Маргаантай мөнгө шилжүүлэгдэх | High | `bakeryBalance`-д `disputed`; `recordPayout` мөн тэр тооцоог ашигладаг; тест |
| Төлсөнөөс их буцаах / давхар шийдвэр | High | Дүнг серверт тооцох; lock + `updateMany where status=open`; зэрэг тест |
| Админ хувийн чат/зургийг шалтгаангүй харах | Med | Маргаантай л; харах бүрийг бүртгэх; тест |
| Гараар бүртгэлийг давхар хийх | Med | `updateMany where status in (failed, manual)`; тест |
