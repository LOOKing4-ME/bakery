# Tasks: payments (V1)

Spec: [SPEC-payments.md](../../SPEC-payments.md) · Plan: [plan.md](plan.md)
Бүх task-д: эхлээд тест (TDD), дуусахад `pnpm lint && pnpm typecheck && pnpm test` ногоон. Шинэ SMS текстийг commit-оос өмнө батлуулна.

---

## Phase 1: Суурь

- [x] **P1: Загварууд, төлвүүд, env** — M
  - Acceptance:
    - `OrderStatus` += `in_progress`, `awaiting_balance`, `ready`, `handed_over`; `Order.handedOverAt?`
    - `Invoice`, `Payment` (`qpayPaymentId @unique`, `late`), `Refund`, `Payout`, `LedgerEntry` (индекс `bakeryId,at`)
    - `AdminActionType` += `reveal_payout_account`, `record_payout`
    - env: `PAYMENT_GATEWAY` (memory|qpay, анхдагч memory), `QPAY_*` (qpay үед заавал); production-д memory бол алдаа
    - custom-order-ын label/badge шинэ төлвүүдийг харуулна (inbox жагсаалт эвдрэхгүй)
  - Verify: env тест, migration ба schema ялгаагүй (`migrate diff`), одоогийн тестүүд ногоон
  - Files: `prisma/schema.prisma`, `src/lib/env.ts`, `src/modules/custom-order/labels.ts`
  - Deps: —
  - Тэмдэглэл (2026-11-22): DB-д CHECK (дүн > 0, ledger-ийн тэмдэг) ба trigger (Payment, Payout, LedgerEntry-г UPDATE/DELETE хийхгүй) нэмсэн.
    "Production-д memory бол алдаа"-г env-д биш P3-ын gateway сонголтод хийнэ: env-д хийвэл `pnpm build` (NODE_ENV=production) унана.
    Төлөгдсөн төлвүүд хэзээ ч `expired` болохгүй, чат бичигдэнэ; `handed_over`-оос хойш 7 хоног.

- [x] **P2: Төлвийн шилжилт, цуцлалт, ledger (цэвэр)** — S
  - Acceptance:
    - `transition`: `depositPaid` (awaiting_deposit→in_progress, `depositDueAt` дотор), `markReady` (тогооч;
      in_progress→awaiting_balance, үлдэгдэл 0 бол ready), `balancePaid` (→ready), `handOver` (тогооч; ready→handed_over),
      `cancelPaid` (тогооч: in_progress/awaiting_balance/ready; хэрэглэгч: зөвхөн in_progress)
    - `refundPlan(order, payments, actor)` → буцаах дүн ба `forfeit` дүн
    - `ledger.ts`: төрөл бүрийн тэмдэг, `balanceOf(entries)`, `payableAt(entries, orders, now)` (48 цаг)
  - Verify: хүснэгтэн unit тест (бүх зөвшөөрөгдөх/үгүй шилжилт, actor)
  - Files: `src/modules/custom-order/state.ts`, `src/modules/payments/{ledger,refunds}.ts` + тест
  - Deps: P1
  - Тэмдэглэл (2026-11-22): цуцлалт хоёр команд — `cancelPaid` (хэрэглэгч, in_progress) ба `bakerCancel` (тогооч, төлөгдсөн бүх төлөв);
    хуучин `cancel` зөвхөн төлбөрөөс өмнө. `closes` одоо `CLOSED_STATUSES` (handed_over орно). `bakeryBalance(entries, orders, now)` →
    `{ total, payable, held }`: цуцлагдсан захиалга даруй, handed_over 48 цагийн дараа. Хоцорсон төлбөр ledger-т орохгүй (P5).

- [x] **P3: `PaymentGateway`** — M
  - Acceptance:
    - Interface: `createInvoice({ref, amount, description, callbackUrl, expiresAt})`, `checkInvoice(id)`, `refund(paymentId)`
    - `memoryGateway`: `markPaid(invoiceId)` тест/dev-д; `qpayGateway`: v2 `auth/token` (кэш, хугацаа дуусахад шинэчлэх),
      `invoice`, `payment/check`, `payment/refund`; алдааг `Result`-аар, түлхүүр log-д орохгүй
  - Verify: mock `fetch`-ээр QPay client-ийн хүсэлтийн хэлбэр, токен шинэчлэлт, алдаа; memory gateway unit
  - Files: `src/modules/payments/gateway/{types,memory,qpay}.ts` + тест
  - Deps: P1
  - Тэмдэглэл (2026-11-22): `cancelInvoice` нэмсэн. QPay-ийн талбарын нэр, `expires_in` (Unix секунд гэж үзсэн, үргэлжлэх хугацааг ч хүлээнэ)
    нь нийтийн v2 баримт бичигт тулгуурласан таамаг — sandbox түлхүүр ирэхэд гараар шалгана. Production-д memory сонговол `gatewayFor` алдаа өгнө.

### Checkpoint A: Суурь
- [x] Тест, lint, typecheck ногоон; migration цэвэр; QPay client түлхүүргүйгээр (memory) ажиллана (2026-11-22)

## Phase 2: Мөнгө орох урсгал

- [x] **P4: Урьдчилгааны нэхэмжлэх** — M
  - Acceptance:
    - `openInvoice(viewer, code, "deposit")`: зөвхөн захиалагч, `awaiting_deposit`; дүн `Quote.deposit`; нэг идэвхтэй
      нэхэмжлэх (давхар дарахад байгааг нь); хугацаа = `depositDueAt`; rate limit
    - `/orders/<code>`: "Урьдчилгаа төлөх" → QR + банкны апп-ын холбоос, хугацаа; dev-д "Төлсөн гэж дуурайх"
  - Verify: integration (дүн, давхар, IDOR 404, expired захиалга), action тест
  - Files: `src/modules/payments/invoices.ts`, `src/app/orders/[code]/payment-*.tsx`
  - Deps: P2, P3
  - Тэмдэглэл (2026-11-22): `Invoice`-д QR (`qrText`, `qrImage`, `shortUrl`, `links`) хадгалдаг migration нэмсэн — дахин ачаалахад ижил QR.
    Зэрэг дарахад `pg_advisory_xact_lock` — нэг л нэхэмжлэх. Үлдэгдлийн нэхэмжлэх (арга хэмжээний өдрийн төгсгөл хүртэл) мөн бэлэн.
    "Төлсөн гэж дуурайх" товчийг P5-д "Төлбөр шалгах"-тай хамт хийнэ (батлах логикгүйгээр утгагүй). E2E: `e2e/payment-journey.spec.ts`.

- [x] **P5: Төлбөр батлах** — M
  - Acceptance:
    - `confirmInvoice(invoiceId, now)` — plan-ийн шийдвэр 3–4; дүн таарахгүй → бүртгэхгүй, log
    - `/api/payments/qpay/callback` (secret token, буруу бол 404); "Төлбөр шалгах" товч
    - Хоцорсон/хаагдсан захиалга → `Payment.late`, захиалга нээгдэхгүй, `Refund` үүснэ
    - SMS: урьдчилгаа орсон → хоёул
  - Verify: integration — давтагдсан callback, хуурамч (unpaid), зэрэг callback + шалгах → нэг `Payment`, хоцорсон → буцаалт
  - Files: `src/modules/payments/confirm.ts`, `src/app/api/payments/qpay/callback/route.ts` + тест
  - Deps: P4
  - Тэмдэглэл (2026-11-22): `confirmInvoice` нь үлдэгдлийг ч батална (P6-д дахин ашиглана). Callback: GET ба POST, токен буруу / нэхэмжлэх
    алга → 404, QPay унасан → 503. "Төлбөр шалгах" ба "Төлсөн гэж дуурайх" (memory + production биш) `/orders/<code>`-д.
    Inbox-д *Хийж байна* (in_progress), *Бэлэн* (awaiting_balance, ready) табуудыг P6-аас урагшлуулж нэмсэн — эс тэгвэл төлөгдсөн
    захиалга inbox-оос алга болно; handed_over → *Хаагдсан*. SMS текстүүд батлуулах хүлээгдэж байна.

- [x] **P6: Бэлэн → үлдэгдэл → хүлээлгэж өгөх** — M
  - Acceptance:
    - Тогооч "Бэлэн" → `awaiting_balance` (эсвэл `ready`); хэрэглэгч "Үлдэгдэл төлөх" (P4/P5-ийг дахин ашиглана) → `ready`
    - Тогооч "Хүлээлгэж өгсөн" (зөвхөн `ready`) → `handed_over`, `handedOverAt`
    - Inbox табууд *Хийж байна*, *Бэлэн*; хэрэглэгч/тогоочийн хуудсанд төлбөрийн түүх
    - SMS: бэлэн/үлдэгдэл → хэрэглэгч · үлдэгдэл орсон → хоёул · хүлээлгэж өгсөн → хэрэглэгч
  - Verify: integration (дараалал, үлдэгдэл 0, буруу actor 404/INVALID), action тест
  - Files: `src/modules/payments/fulfil.ts`, `src/app/dashboard/orders/[code]/*`, `src/modules/custom-order/baker.ts`
  - Deps: P5
  - Тэмдэглэл (2026-11-23): Inbox табууд P5-д хийгдсэн. Мэдэгдэл SMS биш (SPEC-notifications). "Хүлээлгэж өгсөн" нь баталгаажуулах
    алхамтай (буцаах боломжгүй, 48 цаг эхэлнэ). Төлбөрийн түүх (`paymentHistory`) хоёр талын хуудсанд. E2E: `e2e/payment-journey.spec.ts` урсгалыг
    хүлээлгэж өгөх хүртэл үргэлжлүүлсэн.

### Checkpoint B
- [x] Memory gateway-ээр урьдчилгаа → бэлэн → үлдэгдэл → хүлээлгэж өгөх ажиллана (E2E-ээр шалгасан) · бүх команд ногоон · хэрэглэгч баталсан (2026-11-23)

## Phase 3: Буцаалт, шилжүүлэг, баталгаажуулалт

- [x] **P7: Төлбөрийн дараах цуцлалт, буцаалт** — M
  - Acceptance:
    - Тогооч цуцлах (шалтгаантай) → бүх төлбөрийн `Refund` + gateway `refund`; амжилтгүй → `failed`
    - Хэрэглэгч `in_progress`-д цуцлах (анхааруулгатай баталгаажуулалт) → `forfeit` ledger мөр
    - Ledger: буцаалт сөрөг; SMS нөгөө тал руу
  - Verify: integration (дүрэм бүр, gateway алдаа, зэрэг цуцлах ↔ бэлэн)
  - Files: `src/modules/payments/refunds.ts`, хуудсууд
  - Deps: P5 (P6-ийн төлвүүд)
  - Тэмдэглэл (2026-11-23): `src/modules/payments/cancel.ts` (`bakerCancel`, `cancelPaid`) — төлбөр батлахтай ижил advisory lock; нээлттэй
    нэхэмжлэх цуцлагдана (QPay-д best effort). Тогоочийн жагсаалтын "Хэрэглэгч цуцалсан" шошго "Цуцалсан" болсон (тогооч ч цуцлах болсон;
    шалтгаан нь `closedReason`-д). E2E: `e2e/payment-cancel.spec.ts`.

- [x] **P8: Payout** — M
  - Acceptance:
    - `/admin/payouts`: бэйкери тус бүр шилжүүлэх дүн (48 цаг, `bankVerified`), данс масктай; "Дансыг харах" →
      `AdminAction`; "Шилжүүлсэн" (гүйлгээний дугаар) → `Payout` + ledger + `AdminAction` + SMS тогоочид
    - `/dashboard/payouts`: хүлээгдэж буй, боломжтой, шилжүүлсэн
  - Verify: integration (48 цагийн хил, bankVerified=false, давхар тэмдэглэх), админ биш 404, HTML-д бүтэн данс байхгүй
  - Files: `src/modules/payments/payouts.ts`, `src/app/admin/payouts/*`, `src/app/dashboard/payouts/*`
  - Deps: P6
  - Тэмдэглэл (2026-11-23): нэг бэйкерид нэг зэрэг нэг л бүртгэл (advisory lock); ижил гүйлгээний дугаар давтагдахгүй; шилжүүлсэн мэдэгдэл
    тогоочид (SMS биш). Бүтэн данс зөвхөн "Дансыг харах" action-ий хариунд — URL, HTML-д байхгүй. E2E нь `payment-journey.spec.ts`-д.

- [x] **P9: E2E + coverage** — M
  - Acceptance: spec-ийн E2E урсгал (memory gateway), тогооч цуцлах → буцаалт, 375px;
    `vitest.config.mts`-д `src/modules/payments/**` ≥ 90%
  - Verify: `pnpm test:coverage`, `pnpm test:e2e --workers=1`, `pnpm build`
  - Files: `e2e/payment-*.spec.ts`, `vitest.config.mts`
  - Deps: P6, P7, P8
  - Тэмдэглэл (2026-11-23): `payment-deposit.spec.ts` → `payment-journey.spec.ts` (урьдчилгаа → бэлэн → үлдэгдэл → хүлээлгэж өгөх →
    шилжүүлэг, 375px), `payment-cancel.spec.ts`. Coverage 98.0 / 93.9 / 98.6 / 99.7.

### Checkpoint C: Complete
- [x] SPEC-payments.md Success Criteria 1–9 · бүх команд ногоон (E2E --workers=1, memory gateway) · хэрэглэгч баталсан (2026-11-23)
