# Tasks: notifications (delta)

Spec: [SPEC-notifications.md](../../SPEC-notifications.md) · Plan: [plan.md](plan.md)
Бүх task-д: эхлээд тест (TDD), дуусахад `pnpm lint && pnpm typecheck && pnpm test` ногоон.

- [x] **N1: Загвар ба модуль** — M
  - Acceptance:
    - Migration: `Notification { id, userId, text, href, readAt?, createdAt }`, индекс `(userId, createdAt)`, `(userId, readAt)`
    - `notifyUser(userId, text, href)`, `notifyBakeryOwner(bakeryId, text, href)`, `notifyBakeryOpened`, `notifyBakerySuspended`
      — мөр бичнэ, текст ≤ 300 (таслана), буруу `href` → `/`; алдааг log, `false` буцаана
    - `listNotifications(userId, page)`, `unreadCount(userId)`, `openNotification(userId, id)` → дотоод `href` | null,
      `markAllRead(userId)`
  - Verify: integration (мөр, тоо, бусдынх null, давхар нээх, `href` шалгалт)
  - Files: `prisma/schema.prisma`, `src/modules/notifications/{notify,inbox,href,index}.ts` + тест
  - Deps: —

- [x] **N2: Илгээгчдийг шилжүүлэх** — M
  - Acceptance:
    - custom-order (create, baker, customer, products), payments (confirm), bakery-admin (decisions) → `notifications`, зөв `href`
    - `identity/notices.ts` устна; `smsSender` зөвхөн `identity/otp.ts`-д (тест)
    - Одоогийн unit тестүүдийн `memorySms` шалгалт → `Notification` шалгалт (OTP-ынх хэвээр)
  - Verify: `pnpm test` ногоон; OTP тестүүд өөрчлөгдөөгүй
  - Files: дээрх модулиуд + тестүүд
  - Deps: N1
  - Тэмдэглэл (2026-11-22): `test/notices.ts` helper (`notices()`, `clearNotices()`); `src/lib/sms-usage.test.ts` — `smsSender` зөвхөн `otp.ts`-д.
    UI-ийн "SMS очно/илгээлээ" бичвэрүүд "мэдэгдэл" болсон. E2E-ийн OTP-оос бусад SMS шалгалтууд N4 хүртэл унана.

- [x] **N3: Доод цэс ба хуудсууд** — M
  - Acceptance:
    - Root layout-д доод цэс: Нүүр `/`, Мэдэгдэл `/notifications` (тоо, "9+"), Захиалга `/orders`, Профайл `/dashboard`;
      идэвхтэй нь maroon урт товч (дүрс + нэр), бусад дугуй цагаан; нэвтрээгүйд 3 нь `/login`; `aria-current`
    - `/notifications`: жагсаалт (30/хуудас), уншаагүй тодруулсан, UB огноо, "Бүгдийг уншсан"
    - `/notifications/[id]`: уншсан болгоод redirect, бусдынх 404
    - Хуудсын доод зай — цэс контентыг халхлахгүй
  - Verify: route/action тест, браузерт 375px дэлгэцийн зураг
  - Files: `src/app/layout.tsx`, `src/app/bottom-nav*.tsx`, `src/app/notifications/**`
  - Deps: N1
  - Тэмдэглэл (2026-11-22): `e2e/notifications.spec.ts`-ийг N4-өөс урагшлуулж бичсэн (375px дэлгэцийн зураг). Next.js-ийн dev badge
    доод цэсийг халхалж байсан тул `devIndicators.position = "top-right"`. Root layout cookie уншдаг тул бүх хуудас dynamic.

- [x] **N4: E2E ба coverage** — S
  - Acceptance:
    - `e2e/db.ts`-д `lastNotification(e164)`; OTP-оос бусад `lastMessageTo("sms")` → `lastNotification`
    - `e2e/notifications.spec.ts`: хүсэлт → тогоочийн хонхонд 1 → дарахад захиалга, тоо 0; бусдын `/notifications/<id>` 404; 375px
    - `vitest.config.mts`: `src/modules/notifications/**` ≥ 85%
  - Verify: `pnpm test:coverage`, `pnpm test:e2e --workers=1`, `pnpm build`
  - Deps: N2, N3
  - Тэмдэглэл (2026-11-23): helper нь `e2e/notices.ts` (`e2e/db.ts` биш — `sql()` үр дүн буцаадаггүй). 43/43 E2E (`--workers=1`) ногоон;
    `notifications` coverage 100 / 85.2 / 100 / 100.

### Checkpoint: Complete
- [x] SPEC-notifications.md Success Criteria 1–7 · бүх команд ногоон (E2E --workers=1) · хэрэглэгч баталсан (2026-11-23)
