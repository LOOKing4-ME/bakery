# Implementation Plan: payments (V1)

Source spec: [SPEC-payments.md](../../SPEC-payments.md) · Module map: [CAPABILITY-MAP.md](../../CAPABILITY-MAP.md)
Өмнөх модулиуд: [identity](../identity/plan.md), [storefront](../storefront/plan.md), [bakery-admin](../bakery-admin/plan.md),
[custom-order](../custom-order/plan.md) (дууссан)
Статус: approved (2026-11-22)

## Overview
Хэрэглэгч урьдчилгаа, үлдэгдлээ платформын QPay-ээр төлж, захиалга `awaiting_deposit`-аас `handed_over` хүртэл явна;
тогооч цуцалбал буцаалт, хүлээлгэж өгснөөс 48 цагийн дараа админ тогоочид гараар шилжүүлнэ. Эхлээд өгөгдөл, цэвэр
логик, gateway; дараа нь мөнгө орох урсгал (урьдчилгаа → бэлэн → үлдэгдэл → хүлээлгэж өгөх); сүүлд цуцлалт/буцаалт, payout, E2E.

## Architecture Decisions
1. **Төлвийн машин custom-order-д үлдэнэ.** `state.ts`-д шинэ командууд (`depositPaid`, `markReady`, `balancePaid`,
   `handOver`, `cancelPaid`) нэмэгдэнэ; payments тэдгээрийг custom-order-ын `tx`-тэй функцээр дууддаг. Төлөв эзэмшигч нэг л байна.
2. **`PaymentGateway` interface.** `createInvoice`, `checkInvoice`, `refund`. `qpayGateway` (v2 HTTP, токеныг кэшлэнэ) ба
   `memoryGateway` (тест, E2E, dev). `PAYMENT_GATEWAY=memory|qpay`; production-д memory сонгогдвол эхлэхдээ алдаа.
3. **Callback = зөвхөн дохио.** `/api/payments/qpay/callback?token=<QPAY_CALLBACK_SECRET>&invoice=<id>` ирэхэд агуулгыг
   үл тоож `checkInvoice`-ийг дуудна. "Төлбөр шалгах" товч мөн ижил `confirmInvoice(invoiceId)`-ийг дуудна.
4. **Нэг транзакц, idempotent.** `confirmInvoice`: `Payment` (`qpayPaymentId @unique`), `Invoice.status=paid`
   (`updateMany where status=open`), `LedgerEntry`, төлвийн шилжилт + `OrderEvent`. Давхардсан нь unique/guard дээр
   унаж "аль хэдийн бүртгэгдсэн" гэж амжилттай буцна. SMS commit-ийн дараа.
5. **Ledger append-only, тэмдэгтэй бүхэл ₮.** Төрөл бүрийн тэмдгийг нэг газар (`ledger.ts`) тодорхойлж, тогоочийн үлдэгдэл =
   `SUM(amount)`. Мөнгө хадгалагдаж буй (платформд) дүн нь тогоочид хараахан шилжүүлэх эрхгүй хэсгийг `available`-ээс ялгана.
6. **Payout eligibility тооцоолол, cron биш.** `handed_over` + 48 цаг эсвэл `forfeit` мөр → шилжүүлэх боломжтой. Админ
   хуудас ачаалах үед тооцно.
7. **Бүтэн данс зөвхөн нэг server action-аар.** `revealPayoutAccount(admin, bakeryId)` → `AdminAction` мөр бичээд дансыг
   буцаана; клиент state-д л харагдана, URL/log/cache-д орохгүй (`no-store`).
8. **Dev "Төлсөн гэж дуурайх"** — зөвхөн `PAYMENT_GATEWAY=memory` үед харагдах товч; memory gateway-ийн нэхэмжлэхийг
   paid болгоод `confirmInvoice` дуудна (жинхэнэ урсгалыг давтана). E2E үүнийг ашиглана.

## Dependency graph
```
P1 schema ─→ P2 state + ledger (pure) ─┐
P1 ───────→ P3 gateway (memory + qpay) ─┼→ P4 урьдчилгааны нэхэмжлэх ─→ P5 төлбөр батлах (callback, шалгах, хоцорсон)
                                        │                                   └→ P6 бэлэн → үлдэгдэл → хүлээлгэж өгөх
                                        └──────────────────────────────────────→ P7 цуцлалт + буцаалт (P5)
P6 ─→ P8 payout (admin + тогооч)        P6, P7, P8 ─→ P9 E2E + coverage
```

## Task List
Дэлгэрэнгүй: [tasks/todo.md](todo.md)

### Phase 1: Суурь
- [x] P1: Prisma загварууд, шинэ төлвүүд, env
- [x] P2: Төлвийн шинэ шилжилтүүд, цуцлалтын дүрэм, ledger (цэвэр функц)
- [x] P3: `PaymentGateway` — memory ба QPay v2 client

### Checkpoint A: Суурь — тест ногоон, migration цэвэр

### Phase 2: Мөнгө орох урсгал
- [x] P4: Урьдчилгааны нэхэмжлэх (QR) `/orders/<code>`
- [x] P5: Төлбөр батлах — callback, "Төлбөр шалгах", хоцорсон төлбөр, SMS
- [x] P6: Тогооч "Бэлэн" → үлдэгдэл төлөх → "Хүлээлгэж өгсөн"; inbox табууд

### Checkpoint B: Урьдчилгаанаас хүлээлгэж өгөх хүртэл ажиллана (memory gateway) — хэрэглэгч баталсан (2026-11-23)

### Phase 3: Буцаалт, шилжүүлэг, баталгаажуулалт
- [x] P7: Төлбөрийн дараах цуцлалт, буцаалт
- [x] P8: Payout — `/admin/payouts` ("Дансыг харах" + audit), `/dashboard/payouts`
- [x] P9: E2E journey + `payments` coverage ≥ 90%

### Checkpoint C: Complete — SPEC-payments Success Criteria 1–9 хангагдсан (2026-11-23), хэрэглэгч баталсан

## Risks and Mitigations
| Risk | Impact | Mitigation |
|---|---|---|
| Хуурамч callback-аар захиалга "төлөгдсөн" болох | High | Callback-ийн агуулгыг үл тоож `checkInvoice`; secret token; тест: check "unpaid" → юу ч өөрчлөгдөхгүй |
| Давхар бүртгэл (callback давтагдах, шалгах товчтой зэрэг) | High | `qpayPaymentId @unique` + `updateMany where status=open`; зэрэг тест |
| Бүтэн данс алдагдах | High | Ганц reveal action, `AdminAction` мөр, `no-store`; тест: жагсаалт/HTML-д бүтэн дугаар байхгүй |
| QPay API-ийн нарийн ширийн (талбар, буцаалт) тодорхойгүй | Med | Gateway interface-ийн ард; QPay client-ийг mock `fetch`-ээр тестэлнэ; sandbox түлхүүр ирэхэд гараар шалгана |
| Хуулийн/гэрээний асуудал | High | Production нээхээс өмнөх нөхцөл; код memory/sandbox-оор ажиллана |
| Хоцорсон төлбөр ба 24 цагийн expiry-ийн уралдаан | Med | Батлахдаа `depositDueAt`/төлөвийг tx дотор шалгаж, тэнцэхгүй бол `late` + буцаалт |
| Dev дуурайх зам production-д нээгдэх | High | `PAYMENT_GATEWAY=memory` + `NODE_ENV!=production` хоёуланг шаардана; production-д memory бол эхлэхгүй |

## Open Questions
- QPay sandbox түлхүүр (client id/secret, invoice code) хэзээ бэлэн болох — тэр хүртэл memory gateway-ээр.
