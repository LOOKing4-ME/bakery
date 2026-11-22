# Spec: payments — V1

Статус: implemented (2026-11-23; QPay sandbox-оор шалгаагүй) · Module id: `payments` · Хамаарал: `custom-order` (мөн `identity`-ийн `getBakeryPayoutAccount`)

## Objective
Хэрэглэгч захиалгынхаа **урьдчилгаа** болон **үлдэгдлийг QPay-ээр** төлнө. Мөнгө **платформын нэг QPay merchant**-д
орж, захиалгыг **хүлээлгэж өгсний дараа** тогоочид шилжүүлэгдэнэ. V1-д шимтгэл авахгүй. Энэ модуль `custom-order`-ын
захиалгыг `awaiting_deposit`-аас **хүлээлгэж өгсөн** хүртэл үргэлжлүүлж, платформыг бодит хэрэглэгчдэд нээх боломжтой болгоно.

**Урьдчилсан нөхцөл (production):** QPay-тэй aggregator/merchant гэрээ ба хуулийн зөвлөгөө. Гэрээ байгуулагдах хүртэл
зөвхөн QPay sandbox дээр ажиллана. Гэрээ болохгүй бол нөөц хувилбар нь тогооч бүрийн өөрийн merchant (delta spec).

### Төлөвүүд (custom-order-ын `OrderStatus`-д нэмэгдэнэ)
```
awaiting_deposit ──deposit paid──▶ in_progress ──тогооч "Бэлэн"──▶ awaiting_balance ──balance paid──▶ ready
                                                     (үлдэгдэл 0 бол шууд ready)                       │
                                                                                     тогооч "Хүлээлгэж өгсөн"
                                                                                                       ▼
                                                                                                  handed_over
```
- `in_progress`: урьдчилгаа орсон, тогооч хийж байна.
- `awaiting_balance`: тогооч "Бэлэн" дарсан; хэрэглэгч үлдэгдлээ онлайн төлнө. Төлөөгүй бол торт хүлээлгэж өгөхгүй.
  Хугацаа: арга хэмжээний өдрийн төгсгөл хүртэл; дараа нь платформын админ шийднэ (автоматаар хаахгүй).
- `ready`: бүтэн төлөгдсөн, очиж авах / хүргүүлэхэд бэлэн.
- `handed_over`: зөвхөн тогооч тэмдэглэнэ, хэрэглэгчид SMS очно → 48 цагийн дараа тогоочид шилжүүлэх дүн бий болно.
- **Төлбөрийн дараах цуцлалт** (`cancelled`, шалтгаантай):
  - **Тогооч цуцалбал** (`in_progress` / `awaiting_balance` / `ready`) → хэрэглэгчид төлсөн **бүх** мөнгийг буцаана.
  - **Хэрэглэгч цуцалбал** (зөвхөн `in_progress`) → урьдчилгаа **буцаагдахгүй**, тогоочид шилжинэ. Цуцлахын өмнө
    "Урьдчилгаа буцаагдахгүй" гэж анхааруулж баталгаажуулна. `awaiting_balance`-аас хойш хэрэглэгч цуцлахгүй.
  - Маргаан (жишээ нь торт ирээгүй) → `platform-admin` (V1-д админ гараар).

### QPay урсгал
1. Хэрэглэгч `/orders/<code>` дээр **"Урьдчилгаа төлөх"** (эсвэл "Үлдэгдэл төлөх") дарна → сервер QPay **нэхэмжлэх**
   үүсгэнэ. Дүнг зөвхөн тухайн захиалгын `Quote`-оос авна (клиентээс хэзээ ч биш). QR код ба банкны апп-ын холбоосууд харагдана.
   Нэг захиалга, нэг төрөлд (deposit/balance) нэг л идэвхтэй нэхэмжлэх; давхар дарахад байгааг нь буцаана.
2. QPay **callback** (`/api/payments/qpay/callback?token=…`) ирнэ. Callback-ийн агуулгад итгэхгүй: сервер QPay-ийн
   `payment/check`-ээр тухайн нэхэмжлэхийг шалгаж, дүн таарвал л бүртгэнэ. Callback давтагдаж ирж болно — **idempotent**.
3. Хэрэглэгч хуудсан дээр **"Төлбөр шалгах"** дарж болно (callback алдагдсан үед) — мөн адил `payment/check`.
4. Төлбөр бүртгэгдэх = нэг транзакцид: `Payment` мөр, `LedgerEntry`, захиалгын төлөв + `OrderEvent`. SMS commit-ийн дараа.
- **Хоцорсон төлбөр:** урьдчилгаа `depositDueAt`-аас хойш, эсвэл захиалга хаагдсаны дараа орвол захиалга нээгдэхгүй;
  төлбөр бүртгэгдэж, автоматаар **буцаалт** үүснэ.
- Нэхэмжлэхийн хугацаа = `depositDueAt` (урьдчилгаа), арга хэмжээний өдрийн төгсгөл (үлдэгдэл).

### Буцаалт
`Refund { paymentId, amount, reason, status pending|done|failed }`. QPay-ийн буцаалтын API-аар оролдоно; амжилтгүй бол
`failed` болж админ гараар шийднэ. Буцаалт бүр ledger-т сөрөг мөр бичнэ.

### Тогоочид шилжүүлэх (payout)
- `handed_over` болсноос хойш **48 цаг** (маргаан гаргах хугацаа) өнгөрсөн захиалгын тогоочид ногдох дүн (ledger-ийн
  нийлбэр) "шилжүүлэх" жагсаалтад орно. Хэрэглэгч цуцалсан захиалгын урьдчилгаа цуцалсан даруйд орно.
- V1: банкны API байхгүй. Админ `/admin/payouts` дээр бэйкери тус бүрийн дүнг харж, банкаар **гараар** шилжүүлээд
  гүйлгээний дугаартай нь "Шилжүүлсэн" гэж тэмдэглэнэ → `Payout` мөр + ledger-ийн сөрөг мөр + тогоочид SMS.
- Зөвхөн `bankVerified = true` бэйкерид шилжүүлнэ; үгүй бол жагсаалтад "Данс баталгаажаагүй" гэж хүлээнэ.
- Жагсаалтад данс масктай. Бүтэн дугаар зөвхөн `/admin/payouts` дээр **"Дансыг харах"** дарахад гарна; нээсэн бүрийг
  `AdminAction` (`reveal_payout_account`)-д бичнэ. Бүтэн дугаар log, URL, cache-д орохгүй.
- Тогооч самбарт `/dashboard/payouts`: хүлээгдэж буй дүн, хийгдсэн шилжүүлгүүд (данс масктай).

### Ledger
`LedgerEntry { id, bakeryId, orderId?, type deposit|balance|refund|forfeit|payout, amount (₮, тэмдэгтэй), paymentId?,
refundId?, payoutId?, at }` — **append-only**, засахгүй/устгахгүй. Тогоочид ногдох дүн = нийлбэр. Дүнг төгрөгөөр бүхэл тоо.

### Мэдэгдэл (SMS; текстийг хэрэгжүүлэхдээ батлуулна)
Урьдчилгаа орсон → хоёул · "Бэлэн", үлдэгдэл төлөх → хэрэглэгч · үлдэгдэл орсон → хоёул · хүлээлгэж өгсөн → хэрэглэгч ·
төлбөрийн дараах цуцлалт → нөгөө тал (+ буцаалтын мэдээлэл) · шилжүүлсэн → тогооч.

### Хуудсууд
- `/orders/<code>`: төлөх товч, QR, "Төлбөр шалгах", төлбөрийн түүх; цуцлах (анхааруулгатай).
- `/dashboard/orders/<code>`: "Бэлэн", "Хүлээлгэж өгсөн", цуцлах (шалтгаантай), төлбөрийн төлөв.
  Inbox-д шинэ табууд: *Хийж байна* · *Бэлэн* (awaiting_balance + ready).
- `/dashboard/payouts`, `/admin/payouts`.

### Модулийн хил
- **custom-order** гаргана (энэ spec-ийн хүрээнд нэмнэ): `getOrderForPayment(code)`, төлвийн шилжилтүүд
  `markDepositPaid`, `markReady`, `markBalancePaid`, `markHandedOver`, `cancelAfterPayment` — `tx` дотор дуудагдана.
- **identity**-ээс: `getBakeryPayoutAccount` — зөвхөн `/admin/payouts`-д.
- **payments** эзэмшинэ: `Invoice`, `Payment`, `Refund`, `Payout`, `LedgerEntry`, QPay client.
- QPay client нь interface (`PaymentGateway`): production-д QPay v2 HTTP, тестэд **memory gateway** (`memorySms` шиг).

### Өгөгдөл
- `Invoice { id, orderId, purpose deposit|balance, amount, qpayInvoiceId @unique, status open|paid|expired|cancelled,
  expiresAt, createdAt }`
- `Payment { id, invoiceId, qpayPaymentId @unique, amount, paidAt, late Boolean }`
- `Refund`, `Payout { id, bakeryId, amount, bankRef, adminId, at }`, `LedgerEntry` — дээрх.

## Tech Stack · Commands · Code Style
Бусад модультай ижил. Шинэ env: `QPAY_BASE_URL`, `QPAY_CLIENT_ID`, `QPAY_CLIENT_SECRET`, `QPAY_INVOICE_CODE`,
`QPAY_CALLBACK_SECRET` (зөвхөн `.env`). Шинэ dependency шаардлагагүй (`fetch`). `pnpm test:coverage` нь
`src/modules/payments`-д ≥ 90% шаардана (мөнгө тул өндөр).

## Project Structure
```
src/modules/payments/          → gateway (qpay + memory), invoices, callback, refunds, payouts, ledger + *.test.ts; index.ts
src/app/api/payments/qpay/callback/route.ts
src/app/orders/[code]/         → төлбөрийн хэсэг
src/app/dashboard/payouts/     · src/app/admin/payouts/
e2e/payment-*.spec.ts          → memory gateway-ээр (dev/test-д "Төлсөн гэж дуурайх" зөвхөн NODE_ENV!=production)
```

## Testing Strategy
- **Unit:** төлвийн шинэ шилжилтүүд (зөвшөөрөгдөх/үгүй бүгд), үлдэгдэл 0 үед `ready`, ledger-ийн нийлбэр, цуцлалтын дүрэм
  (хэн, аль төлөвт, хэдийг буцаах), payout-ийн 48 цагийн хязгаар.
- **Integration:** callback давтагдах → нэг л `Payment`; хуурамч callback (`payment/check` төлөөгүй гэвэл) → юу ч өөрчлөгдөхгүй;
  дүн таарахгүй → бүртгэхгүй, log; зэрэг callback + "Төлбөр шалгах" → нэг л удаа; хоцорсон төлбөр → буцаалт;
  `bankVerified=false` → payout хийгдэхгүй; IDOR — бусдын захиалгын нэхэмжлэх/төлөх/цуцлах 404; ledger засагдахгүй.
- **Action тест:** нэвтрээгүйд `/login`, буруу эрхэд 404, админ биш `/admin/payouts` 404.
- **E2E:** урьдчилгаа төлөх (memory gateway) → `in_progress` → тогооч "Бэлэн" → үлдэгдэл төлөх → `ready` →
  "Хүлээлгэж өгсөн" → админ шилжүүлэг тэмдэглэх → тогоочийн самбарт харагдана; тогооч цуцлах → буцаалт; 375px.

## Boundaries
- **Always:** дүнг зөвхөн серверийн `Quote`-оос; callback-ийг `payment/check`-ээр баталгаажуулах; төлбөр, ledger, төлөв,
  `OrderEvent` нэг транзакцид; idempotency (`qpayPaymentId @unique`); SMS commit-ийн дараа; мөнгөн дүн бүхэл ₮.
- **Ask first:** SMS текст; шимтгэл нэмэх; 48 цагийн хугацаа өөрчлөх; production QPay түлхүүр ашиглах; бодит буцаалт.
- **Never:** клиентээс ирсэн дүн, callback-ийн агуулгад итгэх; QPay түлхүүр, токен, бүтэн дансны дугаарыг commit/log хийх;
  ledger, `Payment`, `Payout`-ийг засах/устгах; production-д төлбөр "дуурайх" зам нээх; баталгаажаагүй дансанд шилжүүлэх; бүтэн дансыг "Дансыг харах"-аас өөр газар харуулах.

## Success Criteria
1. `awaiting_deposit` захиалгад урьдчилгааны нэхэмжлэх (QR) үүснэ; дүн нь `Quote.deposit`; давхар дарахад нэг л нэхэмжлэх.
2. Баталгаажсан төлбөр → `in_progress`, ledger мөр, `OrderEvent`, SMS хоёуланд; callback давтагдсан/хуурамч/дүн буруу бол
   давхар бүртгэл үүсэхгүй.
3. Тогооч "Бэлэн" → `awaiting_balance` (үлдэгдэл 0 бол `ready`); үлдэгдэл төлөгдмөгц `ready`; "Хүлээлгэж өгсөн" → `handed_over`.
4. Хоцорсон урьдчилгаа захиалгыг дахин нээхгүй, буцаалт үүсгэнэ.
5. Тогооч цуцалбал бүтэн буцаалт; хэрэглэгч `in_progress`-д цуцалбал урьдчилгаа тогоочид; бусад төлөвт цуцлах боломжгүй.
6. `handed_over`-оос 48 цагийн дараа дүн `/admin/payouts`-д; админ тэмдэглэхэд `Payout` + ledger + SMS;
   `bankVerified=false` бол хүлээнэ. Тогооч `/dashboard/payouts`-д харна.
7. Бусдын захиалгын төлбөрийн бүх зам 404; админ биш payout 404; бүтэн данс зөвхөн "Дансыг харах" дарахад, `AdminAction` мөртэй.
8. Ledger-ийн нийлбэр = орсон − буцаасан − шилжүүлсэн, тестээр баталгаажна.
9. Бүх команд ногоон; `payments` coverage ≥ 90%.

## Out of Scope (Deferred)
Платформын шимтгэл · банкны API-аар автомат шилжүүлэг · тогооч бүрийн өөрийн merchant (гэрээ болохгүй бол delta spec) ·
хэсэгчилсэн буцаалт · маргааны урсгал, админы захиалга харах (`platform-admin`) · НӨАТ/и-баримт (ebarimt) · карт, бусад төлбөрийн хэрэгсэл ·
`awaiting_balance`-ийн автомат хаалт.

## Open Questions (шийдсэн 2026-11-22)
1. ~~Админд бүтэн данс~~ — зөвхөн `/admin/payouts`-ийн "Дансыг харах"-аар, `AdminAction`-д бичнэ.
2. ~~Маргааны хугацаа~~ — `handed_over`-оос хойш 48 цаг.
3. ~~Хүлээлгэж өгснийг хэн тэмдэглэх~~ — зөвхөн тогооч; хэрэглэгчид SMS.
4. QPay буцаалтын API — sandbox дээр шалгана; ажиллахгүй бол буцаалт `failed` → админ гараар (таамаг хэвээр).
5. ~~ebarimt~~ — V1-д орохгүй; production нээхээс өмнө хуулийн зөвлөгөөнд асууна.
