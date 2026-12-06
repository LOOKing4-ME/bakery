# Implementation Plan: reviews (V1)

Source spec: [SPEC-reviews.md](../../SPEC-reviews.md) · Module map: [CAPABILITY-MAP.md](../../CAPABILITY-MAP.md)
Өмнөх модулиуд: [identity](../identity/plan.md), [storefront](../storefront/plan.md), [bakery-admin](../bakery-admin/plan.md),
[custom-order](../custom-order/plan.md), [notifications](../notifications/plan.md), [payments](../payments/plan.md) (дууссан)
Статус: approved (2026-11-23)

## Overview
Хүлээлгэж өгсөн захиалгын захиалагч 1–5 од ба сэтгэгдэл үлдээж, хэзээ ч засна. Бэйкерийн хуудсанд дундаж + тоо, дарахад
жагсаалт (товчилсон нэр); тогооч өөрийнхөө үнэлгээг самбарт; админ зохисгүйг нууна. Эхлээд өгөгдөл ба модуль, дараа нь
захиалагч/тогоочийн хуудас, сүүлд нийтийн хуудас + админ нуух, E2E.

## Architecture Decisions
1. **Нэг захиалга — нэг мөр.** `Review.orderId @unique`; бичих = upsert (шинэ бол create + мэдэгдэл, байвал update). Зэрэг
   илгээхэд unique дээр унасныг update болгож дахин оролдоно — мэдэгдэл нэг л удаа.
2. **Эрх `loadOrderFor`-оор.** Зөвхөн `as === "customer"` ба `status === "handed_over"`; бусад нь NOT_FOUND / INVALID_TRANSITION.
3. **Нийтийн өгөгдөлд хувийн мэдээлэл орохгүй.** `listPublicReviews` зөвхөн `{ rating, comment, author: "Сараа Б.", createdAt, edited }`
   буцаана — select-ээр л (код, утас, бүтэн нэр query-д ч орохгүй).
4. **Нуусан = `hiddenAt`.** Нийтийн жагсаалт ба `AVG/COUNT`-д `hiddenAt IS NULL`. Админы нуух нь bakery-admin-ийн
   `decisions.ts`-ээр (зургийн нуухтай адил нэг транзакцид `AdminAction`).
5. **Дэлгэх = `<details>`.** JS-гүйгээр ажиллана; "Цааш үзэх" нь `?reviews=N` (серверт дахин зурж, нээлттэй хэвээр).

## Task List
Дэлгэрэнгүй: [tasks/todo.md](todo.md)
- [x] R1: `Review` загвар, `reviews` модуль (бичих/засах, дундаж, нийтийн ба тогоочийн жагсаалт, нуух), мэдэгдэл
- [x] R2: Захиалагчийн үнэлгээний форм `/orders/<code>`; тогоочийн `/dashboard/reviews`
- [x] R3: `/b/<slug>`-д дундаж + дэлгэх жагсаалт; админ нуух `/admin/bakeries/<slug>`
- [x] R4: E2E + `reviews` coverage ≥ 85%

### Checkpoint: Complete — SPEC-reviews Success Criteria 1–7 хангагдсан (2026-11-23), хэрэглэгч баталсан

## Risks and Mitigations
| Risk | Impact | Mitigation |
|---|---|---|
| Хувийн мэдээлэл нийтэд гарах (бүтэн нэр, код) | High | Нийтийн query зөвхөн шаардлагатай талбар; E2E: HTML-д бүтэн нэр, код байхгүй |
| Хуурамч / давхар үнэлгээ | Med | Зөвхөн `handed_over` захиалгын захиалагч; `orderId @unique`; зэрэг тест |
| Нуусан үнэлгээ дунджид орох | Med | Бүх нийтийн query `hiddenAt: null`; тест |
| Spam засвар | Low | Rate limit (20/цаг/хэрэглэгч) |
