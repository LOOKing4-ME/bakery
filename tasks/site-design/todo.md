# Tasks: site-design

Spec: [SPEC-site-design.md](../../SPEC-site-design.md) · Plan: [plan.md](plan.md)
Бүх task-д: логикт эхлээд тест (TDD); дуусахад `pnpm lint && pnpm typecheck && pnpm test` ногоон, холбогдох E2E ногоон
(`--workers=1`), 375px-д хэвтээ scroll-гүй, шинэ харагдацын зургийг хэрэглэгчид үзүүлнэ. Commit зөвхөн хэрэглэгч хэлэхэд.

- [x] **D1: Суурь** — M
  - Acceptance: `@theme` token; Nunito (cyrillic, cyrillic-ext); `Button`, `Chip`, `Field`, `Card`, `Sheet`, `PageHeader`, `EmptyState`;
    доод цэс ба root layout шинэ өнгөтэй (4 товч хэвээр); 404/403 хуудас
  - Verify: `Sheet`-ийн focus/Esc E2E эсвэл unit; контраст ≥ 4.5:1 тест; notifications E2E
  - Deps: —
  - Тэмдэглэл (2026-11-23): 23 контраст тест, 46/46 E2E. `Sheet`-ийн focus/Esc-ийг анх ашиглах D3-ын E2E шалгана.
- [x] **D2: Нүүрний өгөгдөл** — M
  - Acceptance: `listBakeries({ q, districts, eventTypes, delivery, page })`; карт: `images` (≤ 5, available, нуугдаагүй), `rating`, `delivers`;
    хуучин `?district=&event=` ажиллана; query тоо тогтмол; буруу утгыг үл тооно
  - Verify: integration (хосолсон шүүлтүүр, хайлт, нуугдсан/дууссан бүтээгдэхүүн, draft/suspended, нуугдсан сэтгэгдэл)
  - Deps: —
  - Тэмдэглэл (2026-11-23): "Хүргэлттэй" + дүүрэг хамт бол тэр дүүрэгт хүргэдгийг л гаргана. Одны дундаж `ratingAverages` (reviews). Картын `minBasePrice`-ийг D3 хасна.
- [x] **D3: Нүүр хуудас** — M
  - Acceptance: саравч, уриа, хайлт; гүйлгэхэд уусна, шүүлтүүр тогтоно; олон сонголт, дүүргийн `Sheet`; солигддог зурагтай карт; хоосон төлөв; JS-гүй шүүлтүүр ажиллана
  - Verify: storefront-discovery E2E шинэчлэх + гүйлгэх, олон шүүлтүүр, reduced-motion
  - Deps: D1, D2
  - Тэмдэглэл (2026-11-23): `Sheet`-ийн Esc/focus E2E-д. Бүртгэлийн холбоосууд (нэр, Гарах г.м.) D7 хүртэл нүүрний дээд хэсэгт.

### Checkpoint 1
- [x] Хэрэглэгч нүүрийг үзэж баталсан (2026-11-23)

- [x] **D4: Бэйкерийн хуудас** — M
  - Acceptance: уусдаг ковер, нимгэн мөр, од + сэтгэгдэл, 2 багана, тогтсон 2 товч (нөхцөлөөр); тооцоолуур, портфолио, холбоо барих доор; preview анхааруулга
  - Verify: storefront-public/portfolio/calculator/products, reviews E2E
  - Deps: D1
- [x] **D5: Маягтууд ба нэвтрэлт** — M
  - Acceptance: `/b/<slug>/order`, `/order/products`, login/register/forgot шинэ компонентоор; алдаа гарсан үед бичсэн утга хадгалагдана
  - Verify: auth, password-reset, order-request, order-products E2E
  - Deps: D1
- [x] **D6: Захиалга ба төлбөр** — L (2 commit)
  - Acceptance: Идэвхтэй/Дууссан таб, хийх зүйлтэй нь дээр; явцын зураас, нэг гол товч; чат, үнэлгээ, маргаан, цуцлах; төлбөрийн `Sheet`, амжилт, хугацаа дууссан
  - Verify: order-*, payment-*, reviews, platform-admin E2E; төлөв → гол товч unit тест
  - Deps: D1
  - Тэмдэглэл (2026-11-23): хоёр commit: жагсаалт, дэлгэрэнгүй, чат; дараа нь төлбөрийн `Sheet`, автомат шалгалт, амжилтын дэлгэц.
- [x] **D7: Мэдэгдэл, профайл, бэйкери нээх** — M
  - Acceptance: өдрөөр бүлэглэсэн мэдэгдэл; `/profile`; Гарах баталгаажуулалт; migration `deliveryWanted`; бэйкери нээхэд заавал Тийм/Үгүй; самбарт сануулга
  - Verify: integration (`deliveryWanted` хадгалах, хүргэлт санал болгохгүй), bakery, notifications, auth E2E
  - Deps: D1

### Checkpoint 2
- [x] Захиалагчийн бүх хуудсыг хэрэглэгч үзсэн, баталсан (2026-11-23)

- [x] **D8: Тогоочийн тал** — L (2 commit)
  - Acceptance: самбар, захиалга, шилжүүлэг, сэтгэгдэл, профайл, storefront-ийн бүх тохиргоо шинэ харагдацтай
  - Verify: bakery-profile, storefront-*, order-quote, payment-journey E2E
  - Deps: D1
- [x] **D9: Хөдөлгөөн** — M
  - Acceptance: spec-ийн хүснэгт; эхлээд View Transitions туршилт; reduced-motion; дундуур дарж болно
  - Verify: E2E (шилжилтийн үед дарах, буцах, reduced-motion); navigation тест ногоон
  - Deps: D3–D8
  - Тэмдэглэл (2026-11-23): View Transitions 250 мс хүлээнэ, удаан хуудас шилжилтгүй гарч, дээр нь явцын зураас. Бүтэн хуудасны skeleton (`loading.tsx`) хийгээгүй: 404 хариуны кодыг 200 болгоно; зөвхөн зургийн skeleton.
- [x] **D10: Дуусгах** — M
  - Acceptance: `src/app` (admin-аас бусад) амбер/stone 0 (тестээр); хүртээмж; бүх E2E; coverage босго; build
  - Verify: бүх команд
  - Deps: D9

### Checkpoint 3: Complete
- [x] SPEC-site-design Success Criteria 1–5 · бүх команд ногоон (E2E --workers=1) · хэрэглэгч баталсан (2026-11-24)
