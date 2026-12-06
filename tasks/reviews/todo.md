# Tasks: reviews (V1)

Spec: [SPEC-reviews.md](../../SPEC-reviews.md) · Plan: [plan.md](plan.md)
Бүх task-д: эхлээд тест (TDD), дуусахад `pnpm lint && pnpm typecheck && pnpm test` ногоон. Шинэ мэдэгдлийн текстийг commit-оос өмнө батлуулна.

- [x] **R1: Загвар ба модуль** — M
  - Acceptance:
    - Migration: `Review { id, orderId @unique, bakeryId, customerId, rating, comment, hiddenAt?, createdAt, updatedAt }`,
      CHECK `rating BETWEEN 1 AND 5`, индекс `(bakeryId, createdAt)`; `AdminActionType` += `hide_review`, `unhide_review`
    - `submitReview(viewer, code, { rating, comment })`: зөвхөн `handed_over` захиалгын захиалагч; шинэ бол мэдэгдэл тогоочид;
      байвал засна (мэдэгдэлгүй); rate limit
    - `ratingSummary(bakeryId)` → `{ average (1 аравт), count } | null`; `listPublicReviews(bakeryId, limit)` (товчилсон нэр);
      `listBakeryReviews(bakeryId)`; `reviewFor(orderId)`; `setReviewHidden(bakeryId, reviewId, hidden, tx)`
  - Verify: integration (эрх, төлөв, нэг мөр, зэрэг, засвар, дундаж, нуусан, нэр товчлол, мэдэгдэл)
  - Files: `prisma/schema.prisma`, `src/modules/reviews/{review,summary,names,index}.ts` + тест
  - Deps: —

- [x] **R2: Захиалагч ба тогоочийн хуудас** — M
  - Acceptance:
    - `/orders/<code>` (`handed_over`): 5 одны сонголт + сэтгэгдэл, "Бэйкерийн хуудсанд олон нийтэд харагдана"; өгсөн бол харуулж "Засах";
      нуусан бол "Админ нуусан"
    - `/dashboard/reviews`: дундаж, тоо, жагсаалт (од, сэтгэгдэл, код → захиалга, огноо, "Засварласан", "Админ нуусан"); самбараас холбоос
  - Verify: action тест (нэвтрээгүй → /login, бусад → алдаа), браузерт 375px
  - Deps: R1
  - Тэмдэглэл (2026-11-23): `e2e/reviews.spec.ts`-ийн эхний хэсгийг R2-д бичсэн (375px). `REVIEW_LIMITS` нь client-д зориулж `limits.ts`-д.

- [x] **R3: Нийтийн хуудас ба админ нуух** — M
  - Acceptance:
    - `/b/<slug>`: `★ 4.8 · 23 үнэлгээ` товч (`<details>`); дарахад 20 үнэлгээ, "Цааш үзэх" (`?reviews=40`); үнэлгээгүй бол юу ч үгүй
    - `/admin/bakeries/<slug>`: үнэлгээнүүд, "Нуух / Буцааж харуулах" → bakery-admin `decisions.ts`, `AdminAction`, түүхэнд шошго
  - Verify: integration (нуусан нь нийтэд, дунджид байхгүй), HTML-д бүтэн нэр/код байхгүй
  - Deps: R1
  - Тэмдэглэл (2026-11-23): `?reviews=N` нь 20–200 хооронд хязгаарлагдсан. E2E нь `e2e/reviews.spec.ts`-д (нийтийн хуудас, нэвтрээгүй, админ нуух).

- [x] **R4: E2E ба coverage** — S
  - Acceptance: spec-ийн E2E урсгал (`e2e/reviews.spec.ts`), админ нуух, 375px; `vitest.config.mts`-д `src/modules/reviews/**` ≥ 85%
  - Verify: `pnpm test:coverage`, `pnpm test:e2e --workers=1`, `pnpm build`
  - Deps: R2, R3
  - Тэмдэглэл (2026-11-23): coverage 98.6 / 93.5 / 100 / 100; уралдаанд ялагдсан create → засвар болох замыг тестэлсэн.

### Checkpoint: Complete
- [x] SPEC-reviews.md Success Criteria 1–7 · бүх команд ногоон (E2E --workers=1) · хэрэглэгч баталсан (2026-11-23)
