# Tasks: storefront (V1)

Spec: [SPEC-storefront.md](../../SPEC-storefront.md) · Plan: [plan.md](plan.md)
Бүх task-д: эхлээд тест (TDD), дуусахад `pnpm lint && pnpm typecheck && pnpm test` ногоон.

---

## Phase 1: Суурь

- [x] **S1: Storefront схем + ImageStore** — M
  - Acceptance:
    - `sharp` нэмэх (spec-ээр батлагдсан); Windows дээр ажиллахыг шалгах
    - Prisma: `District`, `EventType` enum, `StorefrontProfile` (1:1 Bakery)
    - `ImageStore` + `LocalDiskImageStore`; `processUpload(bytes)`: эхний байтаар JPEG/PNG/WebP, ≤5 MB, WebP ≤1600px, metadata арилгана
    - `/media/[...key]` route: зөвхөн санамсаргүй key-тэй, path traversal хориглоно, immutable cache
    - Server Action body ≤ 6 MB
  - Verify: unit (төрөл таних, хэмжээ) + integration (GPS-тэй JPEG → EXIF-гүй WebP; traversal 404)
  - Files: `prisma/schema.prisma`, `src/lib/images/*`, `src/app/media/[...key]/route.ts`, `next.config.ts`
  - Deps: —

- [x] **S2: Танилцуулгын тохиргоо** — M
  - Acceptance:
    - `/dashboard/storefront` (эзэн л): about ≤2000, ажлын цаг, дүүрэг, арга хэмжээний төрлүүд, лого, нүүр зураг
    - Зураг солиход хуучныг устгана; хадгалалт `requireBakeryOwner`-тэй
  - Verify: integration (хадгалах, хязгаар, эрх) + гараар upload
  - Files: `src/modules/storefront/{profile,schemas}.ts` + тест, `src/app/dashboard/storefront/*`
  - Deps: S1

- [x] **S3: Нийтийн `/b/<slug>` хуудас** — M
  - Acceptance:
    - `getPublicBakery(slug)`: зөвхөн approved; `PUBLIC_BAKERY_SELECT` ашиглана
    - Эзэн өөрийн approved биш дэлгүүрийг "Урьдчилан харах" туузтай харна; бусдад 404
    - HTML-д регистр, данс, эзний утас байхгүй
  - Verify: integration (харагдах дүрэм, select-д хувийн багана байхгүй) + E2E (404 / preview / approved)
  - Files: `src/modules/storefront/public.ts` + тест, `src/app/b/[slug]/page.tsx`, `src/modules/storefront/index.ts`
  - Deps: S2

### Checkpoint A
- [x] Боовчин танилцуулгаа тохируулж, батлагдсаны дараа `/b/<slug>`-д харагдана · хүнээр хянуулах

---

## Phase 2: Үнэ ба агуулга

- [x] **S4: Үнийн загвар + `quoteCustomCake`** — S
  - Acceptance:
    - `CakeSize`, `OptionGroup` (multi), `CakeOption` хүснэгтүүд
    - Цэвэр `computeQuote(config, selection)`: суурь + нэмэлтүүд; буруу/өөр бэйкерийн ID, нэг сонголттой бүлэгт хоёр → алдаа
    - `quoteCustomCake(bakeryId, selection)` DB-ээс уншина; spec жишээ 80,000+5,000+15,000 = 100,000₮
  - Verify: unit + integration
  - Files: `src/modules/storefront/{quote,pricing}.ts` + тест, `prisma/schema.prisma`
  - Deps: S1

- [x] **S5: Үнийн тохиргооны самбар** — M
  - Acceptance:
    - `/dashboard/storefront/pricing`: хэмжээ 1–12 (нэр, хүн, суурь үнэ), нэмэлтийн бүлэг/сонголт, хамгийн бага хугацаа 0–60
    - Дараалал солих, устгах; үнэ бүхэл ₮ ≥ 0
  - Verify: integration (хязгаар, эрх) + E2E (тохируулах)
  - Files: `src/modules/storefront/pricing.ts`, `src/app/dashboard/storefront/pricing/*`
  - Deps: S3, S4

- [x] **S6: Нийтийн үнийн тооцоолуур** — S
  - Acceptance: `/b/<slug>`-д хэмжээ, нэмэлт сонгоход дүн шууд шинэчлэгдэнэ (`computeQuote`); захиалах товч "Удахгүй"
  - Verify: E2E (сонголт → 100,000₮)
  - Files: `src/app/b/[slug]/calculator.tsx`, `src/lib/money.ts` (`formatMnt`) + тест
  - Deps: S5

- [x] **S7: Портфолио** — M
  - Acceptance:
    - ≤ 30 зураг; тайлбар, арга хэмжээ, хэмжээ?, ойролцоо үнэ?; устгахад файл устна
    - `/b/<slug>`-д арга хэмжээгээр шүүнэ
  - Verify: integration (хязгаар, эрх, файл устах) + E2E (upload → нийтэд)
  - Files: `src/modules/storefront/portfolio.ts` + тест, `src/app/dashboard/storefront/portfolio/*`, `src/app/b/[slug]/*`
  - Deps: S3

### Checkpoint B
- [x] Үнийн тооцоолуур ба портфолио нийтийн хуудсанд ажиллана · хүнээр хянуулах

---

## Phase 3: Бүтээгдэхүүн, хүргэлт, хайлт

- [x] **S8: Бэлэн бүтээгдэхүүн** — M
  - Acceptance: ≤ 50; нэр, тайлбар, үнэ, боломжтой эсэх, бэлтгэх хугацаа, ≤ 4 зураг; `getProduct`; нийтэд зөвхөн боломжтой нь
  - Verify: integration + E2E
  - Files: `src/modules/storefront/products.ts` + тест, `src/app/dashboard/storefront/products/*`, `src/app/b/[slug]/*`
  - Deps: S3

- [x] **S9: Хүргэлтийн тохиргоо** — S
  - Acceptance: очиж авах / хүргэх (тогтмол төлбөр, дүүргүүд); хоёулаа унтраалттай бол татгалзана; `getFulfillment`; нийтэд харагдана
  - Verify: integration + E2E
  - Files: `src/modules/storefront/fulfillment.ts` + тест, `src/app/dashboard/storefront/fulfillment/*`
  - Deps: S3

- [x] **S10: Нүүр хуудасны жагсаалт** — M
  - Acceptance: зөвхөн approved; лого, нэр, дүүрэг, хамгийн бага суурь үнэ; дүүрэг ба арга хэмжээгээр шүүх (URL query); 20-оор хуудаслах
  - Verify: integration (шүүлтүүр query) + E2E ("Хан-Уул" + "Хурим")
  - Files: `src/modules/storefront/discovery.ts` + тест, `src/app/page.tsx`
  - Deps: S5, S9

- [x] **S11: E2E journey + coverage gate** — S
  - Acceptance: боовчин бүгдийг тохируулна → CLI батална → үйлчлүүлэгч шүүж олоод үнэ харна; storefront coverage ≥ 85% босго
  - Verify: `pnpm test:coverage && pnpm test:e2e && pnpm build`
  - Files: `e2e/storefront-journey.spec.ts`, `vitest.config.mts`
  - Deps: S6, S7, S8, S10

### Checkpoint C: Complete
- [x] SPEC-storefront.md Success Criteria 1–7 · бүх команд ногоон · хүнээр хянуулах
