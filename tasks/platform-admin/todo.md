# Tasks: platform-admin (V1)

Spec: [SPEC-platform-admin.md](../../SPEC-platform-admin.md) · Plan: [plan.md](plan.md)
Бүх task-д: эхлээд тест (TDD), дуусахад `pnpm lint && pnpm typecheck && pnpm test` ногоон. Шинэ мэдэгдлийн текстийг commit-оос өмнө батлуулна.

- [x] **A1: Загварууд ба дүрмүүд** — M
  - Acceptance:
    - Migration: `Dispute`, `DisputeStatus`, `RefundStatus.manual`, `Refund.bankRef?`, `Refund.disputeId?`,
      `AdminActionType` += `resolve_dispute`, `retry_refund`, `record_manual_refund`, `view_order_chat`
    - `bakeryBalance`: нээлттэй маргаантай захиалга held (payments/ledger, payouts)
    - `canViewOrderImage`: админд зөвхөн маргаантай захиалгын зураг
  - Verify: payments/custom-order-ын тестүүд ногоон + шинэ тест (held, зургийн хандалт)
  - Deps: —
  - Тэмдэглэл (2026-11-23): маргааны зураг (`Dispute.imageKeys`) мөн `/orders/media`-аар оролцогч ба админд л харагдана.

- [x] **A2: Маргаан нээх ба шийдэх** — M
  - Acceptance:
    - `openDispute(viewer, code, { reason }, images, now)`: захиалагч, `handed_over`, 48 цагийн дотор, нэг л; зураг хувийн санд; тогоочид мэдэгдэл
    - `resolveDispute(admin, disputeId, { outcome: full|partial|reject, amount?, reason }, now)`: lock, нэг л шийдвэр, дүн ≤ төлсөн,
      Refund (`pending`/`manual`), ledger, `AdminAction`; commit-ийн дараа QPay буцаалт; хоёр талд мэдэгдэл
    - `/orders/<code>`: "Асуудал мэдэгдэх" (48 цаг), маргааны төлөв; `/dashboard/orders/<code>`: маргааны төлөв
  - Verify: integration (хил, эрх, held, гурван шийдвэр, ledger нийлбэр, зэрэг)
  - Deps: A1
  - Тэмдэглэл (2026-11-23): бүтэн буцаалт QPay-ээр зөвхөн бүхэл төлбөрт; бусад тохиолдолд `manual`. `e2e/platform-admin.spec.ts`-ийн эхний хэсэг (маргаан нээх) бичигдсэн.

- [x] **A3: Админы маргаан ба буцаалт** — M
  - Acceptance:
    - `/admin/disputes`: нээлттэй эхэнд; `/admin/disputes/<id>`: захиалга, шалтгаан, зураг, чат (харсныг бүртгэнэ), шийдвэрийн форм
    - `/admin/refunds`: `failed` / `manual` — "QPay-ээр дахин оролдох", "Гараар буцаасан" (гүйлгээний дугаар); захиалагчид мэдэгдэл
  - Verify: action тест (anon → /login, админ бус → 403), давхар бүртгэл үгүй
  - Deps: A2
  - Тэмдэглэл (2026-11-23): "дахин оролдох" эхлээд буцаалтыг `pending` болгож авдаг тул хоёр админ зэрэг дарахад QPay-д нэг л хүсэлт. E2E-д нэмэгдсэн.

- [x] **A4: Админы захиалга харах** — S
  - Acceptance: `/admin/orders` (кодоор хайх, төлөвөөр шүүх, 50-аар); `/admin/orders/<code>` (төлөв, түүх, санал, төлбөр, буцаалт,
    ledger, маргаан; чат зөвхөн маргаантай); админы нүүрт холбоосууд (Захиалга, Маргаан, Буцаалт, Шилжүүлэг)
  - Verify: integration/route тест, 375px
  - Deps: A1
  - Тэмдэглэл (2026-11-23): дэлгэрэнгүйд чат харуулахгүй — "Маргаан ба чат" холбоосоор маргааны хуудас руу (тэнд бүртгэгдэнэ).

- [x] **A5: E2E ба coverage** — S
  - Acceptance: spec-ийн E2E (`e2e/platform-admin.spec.ts`); `vitest.config.mts`-д `src/modules/platform-admin/**` ≥ 90%
  - Verify: `pnpm test:coverage`, `pnpm test:e2e --workers=1`, `pnpm build`
  - Deps: A2–A4
  - Тэмдэглэл (2026-11-23): coverage 98.0 / 92.2 / 94.9 / 100. E2E нь A2–A4-т алхам алхмаар бичигдсэн.

### Checkpoint: Complete
- [x] SPEC-platform-admin.md Success Criteria 1–7 · бүх команд ногоон (E2E --workers=1) · хэрэглэгч баталсан (2026-11-23)
