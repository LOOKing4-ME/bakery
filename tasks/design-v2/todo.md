# Tasks: design-v2

Spec: [SPEC-design-v2.md](../../SPEC-design-v2.md) · Plan: [plan.md](plan.md)
Бүх task-д: логикт эхлээд тест (TDD); дуусахад `pnpm lint && pnpm typecheck && pnpm test` ногоон, холбогдох E2E ногоон
(`--workers=1`), 375px-д хэвтээ scroll-гүй, шинэ дэлгэцийн зургийг (гэрэл, бараан) хэрэглэгчид үзүүлнэ. Commit зөвхөн хэрэглэгч хэлэхэд.

## V1: Token v2, Manrope, дэвсгэр, бараан горим — M
- Acceptance: `@theme` шинэ утгууд + `html.dark` хувилбар; Manrope (cyrillic, өөрөө serve), Nunito хасагдсан; ягаан gradient дэвсгэр;
  `theme` cookie (`light`/`dark`), байхгүй бол төхөөрөмжийнх; JS-гүй ч зөв өнгө.
- Verify: `tokens.test.ts` хоёр горимын контраст ≥ 4.5:1; theme cookie унших unit; build-ийн route жагсаалт өөрчлөлтгүй; нүүр, бэйкери, захиалгын зураг хоёр горимд.
- Files: `src/app/globals.css`, `src/app/layout.tsx`, `src/app/theme.ts` (+test), `src/app/tokens.test.ts`, `src/app/design.test.ts`.
- Dependencies: байхгүй.

## V2: Нийтлэг компонент, доод цэс — M
- Acceptance: `Button`, `Chip`, `Field`, `Card`, `Sheet`, `PageHeader` шинэ хэлбэртэй (том радиус, 60px үндсэн товч); доод цэс хөвөгч шил,
  Нүүр · Чат · Захиалга · Профайл (Чат → одоогийн захиалгын чат / хоосон төлөв); Мэдэгдэл хонх нүүрний толгойд уншаагүйн тоотой;
  тогоочийн цэс Самбар · Захиалга · Чат · Профайл.
- Verify: `notifications.spec`, `motion.spec`, `accessibility.spec` ногоон; цэс агуулга дарахгүй (375px).
- Files: `src/components/ui/*`, `src/app/bottom-nav.tsx`, `src/app/bottom-nav-items.tsx`.
- Dependencies: V1.

## V3: Featured өгөгдөл ба дүрэм — M
- Acceptance: migration `FeaturedBakery` + `AdminActionType` `feature_add|feature_remove|feature_move`; `featured.ts`: нүүрний жагсаалт
  (нийтлэгдсэн, хаагдаагүй, ≥ 1 харагдах зураг, дараалалтай, ≤ 8), админы жагсаалт (шалтгаантай), нэмэх / хасах / зөөх (транзакц, audit, давхардалгүй, ≤ 8).
- Verify: unit/integration — бүх дүрэм, админ биш татгалзах, audit мөр; `featured` coverage ≥ 90%.
- Files: `prisma/schema.prisma`, `prisma/migrations/*`, `src/modules/storefront/featured.ts` (+test).
- Dependencies: байхгүй (V1-тэй зэрэг болно).

## V4: Админ: «Санал болгож буй» — M
- Acceptance: `/admin/featured` (PC: урьдчилан харах, сонгосон N / 8, ↑ ↓ ×, хайж нэмэх; утас: доороос цонх); админы цэсэнд оруулах;
  утасны админ самбар (`/admin` утсан дээр) → «Санал болгож буй». Нүүрэнд харагдахгүй бэйкерийн шалтгаан бичигдэнэ.
- Verify: E2E — админ нэмж, дараалал сольж, хасна; админ биш 404/403; 375px ба 1280px зураг.
- Files: `src/app/admin/featured/*`, `src/app/admin/layout.tsx`, `src/app/admin/page.tsx`, `e2e/admin-featured.spec.ts`.
- Dependencies: V2, V3.

## Checkpoint 1
- [ ] Бүх команд ногоон · [ ] хэрэглэгч localhost дээр өнгө, бараан горим, админы хуудсыг үзэж баталсан

## V5: Нүүр: хайлт, шүүлтүүр, жагсаалт — M
- Acceptance: толгойд хайлт + хонх; хайлтын санал (түргэн шүүлтүүр, ≤ 4 таарах бэйкери); 3 шүүлтүүр (арга хэмжээ, хүргэлттэй, захиалгат торт),
  идэвхтэй чип ✕-тэй; дүүргийн чип хасагдаж хайлт дүүргийг таана, хуучин `?district=` ажиллана; жагсаалт мөрөөр, зураг солигдоно;
  доош гүйлгэхэд толгой нуугдаж, дээш гарахад гарна. JS-гүй ажиллана.
- Verify: `storefront-discovery.spec` шинэчлэгдэж ногоон; discovery unit (хайлт дүүргээр, хуучин URL).
- Files: `src/app/page.tsx`, `src/app/home-search.tsx`, `src/app/district-filter.tsx` (хасах), `src/modules/storefront/discovery.ts`.
- Dependencies: V2.

## V6: Нүүр: «Санал болгож буй» карусель — M
- Acceptance: featured-ээс эргэлдэх 3D карусель (хуруу, цэг, дундахыг дарахад бэйкери); хоосон бол хэсэг байхгүй; шүүлтүүр/хайлттай үед нуугдана;
  гүйлгэхэд уусч жижгэрнэ; reduced-motion / JS-гүй үед хэвтээ жагсаалт.
- Verify: E2E — админ сонгосон дараалал нүүрэнд; гараар карусель; нүүрний query тоо бэйкерийн тооноос хамаарахгүй.
- Files: `src/app/page.tsx`, `src/app/featured-carousel.tsx`, `e2e/home-featured.spec.ts`.
- Dependencies: V3, V5.

## V7: Бэйкерийн хуудас, бүтээгдэхүүн — M
- Acceptance: ковергүй толгой (буцах; «Асуух» нуугдсан), том нэр, од · сэтгэгдэл · дүүрэг · хүргэлт, танилцуулга, «Өөрийн торт бүтээх» карт,
  бүтээгдэхүүн мөрөөр; бүтээгдэхүүний дэлгэрэнгүй том зурагтай, «Сагсанд нэмэх · үнэ» → одоогийн маягт. Урьдчилан харах анхааруулга хэвээр.
- Verify: `bakery*.spec`, `storefront-public.spec`, `order-products.spec` ногоон.
- Files: `src/app/b/[slug]/page.tsx` ба хүүхэд компонентууд.
- Dependencies: V2.

## V8: Захиалагчийн бусад хуудас — M
- Acceptance: захиалгууд, дэлгэрэнгүй, төлбөрийн цонх, амжилттай, мэдэгдэл, профайл («Бараан горим» switch cookie-д), бэйкери нээх, нэвтрэх/бүртгүүлэх/нууц үг mockup-ынхоор.
- Verify: `order-*`, `payment-*`, `notifications`, `auth`, `password-reset`, `journey` spec ногоон; switch E2E (солиод reload хийхэд хадгалагдана).
- Files: `src/app/orders/**`, `src/app/notifications/**`, `src/app/profile/**`, `src/app/(public)/**`.
- Dependencies: V1, V2.

## Checkpoint 2
- [ ] Бүх команд ногоон · [ ] хэрэглэгч захиалагчийн урсгалыг хоёр горимд үзэж баталсан

## V9: Тогоочийн хуудсууд — M
- Acceptance: самбар (том «шинэ хүсэлт» карт, тоонууд, жагсаалт), захиалга, үнийн санал, storefront тохиргоо mockup-ынхоор.
- Verify: `baker-pages.spec`, `storefront-*`, `order-quote.spec`, `order-accept.spec` ногоон.
- Files: `src/app/dashboard/**`.
- Dependencies: V2.

## V10: Хөдөлгөөн, E2E, хүртээмж, цэвэрлэгээ — M
- Acceptance: карусель 550 мс, толгой 250 мс нэмэгдсэн; хүртээмжийн шалгалт хоёр горимд бүх шинэ хуудсанд; Nunito, хуучин утга үлдээгүй;
  SPEC-design-v2 → implemented, site-design spec-д холбоос.
- Verify: бүх команд, бүх E2E (`--workers=1`) ногоон; бүх дэлгэцийн зургийг хэрэглэгчид.
- Files: `src/app/globals.css`, `e2e/accessibility.spec.ts`, `e2e/motion.spec.ts`, `SPEC-design-v2.md`, `CAPABILITY-MAP.md`.
- Dependencies: V1–V9.

## Checkpoint 3: Complete
- [ ] Success Criteria 1–5 · [ ] хэрэглэгч баталсан
