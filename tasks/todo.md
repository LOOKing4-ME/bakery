# Tasks: bakery-admin (V1)

Spec: [SPEC-bakery-admin.md](../SPEC-bakery-admin.md) · Plan: [plan.md](plan.md)
Бүх task-д: эхлээд тест (TDD), дуусахад `pnpm lint && pnpm typecheck && pnpm test` ногоон.

---

## Phase 1: Суурь интерфэйсүүд

- [x] **A1: identity — түр хаах / дахин нээх / жагсаалт** — M
  - Acceptance:
    - `Bakery.suspendedReason`; `suspendBakery(slug, reason, tx?)` (5–500 тэмдэгт; `approved`/`pending` → `suspended`),
      `unsuspendBakery(slug, tx?)` (профайл бүрэн → `approved`, эс бөгөөс `pending`; шалтгаан арилна)
    - Тэмдэглэл: `getSuspension` тусдаа хэрэггүй болсон — эзний самбар `getOwnedBakery`-ийн `suspendedReason`-ийг уншина
    - `listBakeriesForAdmin({ status?, q?, queue?: "review" | "reverify", page })` — 20-оор, хайлт нэр/slug
    - `approveBakery`-д `tx` нэмэх; батлах/дахин нээх/түр хаах SMS-ийг транзакцийн дараа илгээх туслах
    - Эзний самбарт түр хаагдсан тууз + шалтгаан
  - Verify: integration (шилжилтүүд, буруу төлөв, шалтгааны урт, жагсаалт/хайлт) + memory SMS
  - Files: `prisma/schema.prisma`, `src/modules/identity/{suspension,admin-list}.ts` + тест, `src/modules/identity/index.ts`, `src/app/dashboard/page.tsx`
  - Deps: —

- [ ] **A2: storefront — зураг нуух** — M
  - Acceptance:
    - `HiddenImage { imageKey @id, bakeryId, hiddenAt }`; `listBakeryImages(bakeryId)` (лого, нүүр, портфолио, бүтээгдэхүүн; нуусан эсэх),
      `setImageHidden(bakeryId, key, hidden, tx?)` — зөвхөн тухайн бэйкерийн зураг
    - Нийтийн бүх query болон `/media` нуусан key-г алгасна (404); эзний самбарт "Админ нуусан" тэмдэг
    - Эзэн зургаа устгахад `HiddenImage` мөр устна
  - Verify: integration (query бүр) + `/media` route тест
  - Files: `prisma/schema.prisma`, `src/modules/storefront/{moderation,public,portfolio,products,profile,discovery}.ts`, `src/app/media/[...key]/route.ts`, самбарын хуудсууд
  - Deps: —

### Checkpoint A
- [ ] Шинэ интерфэйсүүд тесттэй, нуусан зураг хаана ч харагдахгүй · хүнээр хянуулах

---

## Phase 2: Админ модуль ба хуудсууд

- [ ] **A3: bakery-admin — audit + action-ууд** — M
  - Acceptance:
    - `AdminAction` хүснэгт; `approve`, `reverifyBank`, `suspend`, `unsuspend`, `hideImage`, `unhideImage` — тус бүр нэг транзакцид үйлдэл + audit
    - Audit мөр засагдах/устгагдах замгүй; `listActions(bakeryId)` шинэ нь эхэнд
    - Бүх action `requireRole("admin")`
  - Verify: integration (транзакц rollback, audit нэг мөр) + action тест (admin биш → 403)
  - Files: `src/modules/bakery-admin/{audit,actions,index}.ts` + тест, `prisma/schema.prisma`
  - Deps: A1, A2

- [ ] **A4: `/admin` дараалал** — S
  - Acceptance: "Шалгах" ба "Данс дахин шалгах" хэсэг тоотой; бүх бэйкер — төлвийн шүүлт, хайлт, хуудаслалт (GET маягт)
  - Verify: E2E
  - Files: `src/app/admin/page.tsx`
  - Deps: A3

- [ ] **A5: `/admin/bakeries/<slug>` дэлгэрэнгүй** — M
  - Acceptance: шалгах мэдээлэл (данс масктай), урьдчилан харах холбоос, үйлдлүүд (батлах `reviewedVersion`-тэй, түр хаах шалтгаантай,
    дахин нээх), зургийн жагсаалт нуух/харуулах, түүх; `/b/<slug>` админд ямар ч төлөвт
  - Verify: E2E
  - Files: `src/app/admin/bakeries/[slug]/*`, `src/app/b/[slug]/page.tsx`
  - Deps: A4

### Checkpoint B
- [ ] Админ вэбээр бүх үйлдлийг хийж, түүх харагдана · хүнээр хянуулах

---

## Phase 3

- [ ] **A6: CLI `admin:add` / `admin:remove`** — S
  - Acceptance: имэйл эсвэл утсаар бүртгэлтэй хэрэглэгчийг admin болгох/хасах; сүүлийн admin-ыг хасахгүй; олдохгүй бол тайлбартай алдаа
  - Verify: `scripts/cli-core.test.ts`
  - Files: `scripts/cli-core.ts` + тест, `src/modules/identity/admin-seed.ts`
  - Deps: —

- [ ] **A7: E2E journey + coverage gate** — S
  - Acceptance: админ дараалал → батлах (SMS) → зураг нуух (нийт, `/media` 404) → түр хаах (404, SMS, эзний тууз) → дахин нээх; түүхэнд мөрүүд;
    `src/modules/bakery-admin` coverage ≥ 85% босго
  - Verify: `pnpm test:coverage && pnpm test:e2e && pnpm build`
  - Files: `e2e/bakery-admin-journey.spec.ts`, `vitest.config.mts`
  - Deps: A5, A6

### Checkpoint C: Complete
- [ ] SPEC-bakery-admin.md Success Criteria 1–8 · бүх команд ногоон · хүнээр хянуулах
