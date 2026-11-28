# Tasks: cake-builder

Spec: [SPEC-cake-builder.md](../SPEC-cake-builder.md) · Plan: [plan.md](plan.md)
Бүх task-д: логикт эхлээд тест; дуусахад `pnpm lint && pnpm typecheck && pnpm test` ногоон, холбогдох E2E ногоон (`--workers=1`),
375px-д хэвтээ scroll-гүй, шинэ дэлгэцийн зургийг хэрэглэгчид үзүүлнэ. Commit зөвхөн хэрэглэгч хэлэхэд.

## C1: Каталог, хүснэгт, үнэ — M
- Acceptance: `catalog.ts` (хэлбэр 3, хэмжээ 8, давхар 1–5, амт 8, өнгө 8 + дурын, чимэглэл 6, бичиг); migration `CakeChoice`,
  `StorefrontProfile.customCakes`; `quoteCake` — суурь + хэлбэр + давхар + амт + өнгө + Σ чимэглэл + бичиг; доод жин, давхардал, танихгүй түлхүүр татгалзана.
- Verify: unit (бүх төрөл, хил, алдаа бүр); `cake-builder` coverage ≥ 90%.
- Files: `prisma/schema.prisma`, migration, `src/modules/cake-builder/{catalog,quote}.ts` (+test).

## C2: Тогоочийн «Торт, сонголт, үнэ» — M
- Acceptance: `/dashboard/storefront/cake`: ангилал бүр таб; checkbox, нэмэлт үнэ, хэмжээнд суурь үнэ, давхарт доод жин; «Бүгдийг сонгох»;
  өөрийн амт (≤ 10); захиалгын хугацаа; хадгалахад сервер шалгана; «бэлэн биш» бол юу дутууг хэлнэ; «Захиалагчийн нүдээр харах».
- Verify: unit (setup хадгалах, ready шалтгаан); E2E тогооч тэмдэглэж хадгална.
- Files: `src/modules/cake-builder/{setup,ready,actions}.ts`, `src/app/dashboard/storefront/cake/*`.

## C3: Бэйкери нээх ба шүүлтүүр — S
- Acceptance: нээх 2-р алхамд «Захиалгат торт хийдэг үү?» Тийм/Үгүй (заавал); самбарт солих; нүүрний шүүлтүүр, шошго = `customCakes` ба бэлэн.
- Verify: unit discovery; E2E bakery.spec шинэчлэгдсэн.
- Files: identity bakery open, `open-bakery-form.tsx`, `discovery.ts`.

## Checkpoint 1

## C4: Захиалагчийн 7 алхам ба 3D — L
- Acceptance: `/b/<slug>/cake` (зөвхөн бэлэн бэйкерид): Хэлбэр+хэмжээ, Давхар, Амт, Өнгө, Чимэглэл (олон), Бичиг+тайлбар, Жишээ зураг;
  ганц сонголттой алхам нуугдана; доод жин зөрчсөн давхар идэвхгүй, шалтгаантай; доор «Буцах» / «Дараах» + үнэ; CSS 3D торт хуруугаар эргэнэ;
  сонголт `sessionStorage`-д.
- Verify: unit `cakeLook`; E2E алхмуудаар явна, үнэ зөв, нуугдах алхам, 375px.
- Files: `src/app/b/[slug]/cake/*`, `src/modules/cake-builder/look.ts`.

## C5: Огноо, хүргэлт ба илгээх — M
- Acceptance: canvas «4c»: товч мэдээлэл + Засах, 14 өдөр, 4 цаг, очиж авах/хүргүүлэх, тайлбар, «Хүсэлт илгээх»; нэвтрээгүй бол нэвтэрч буцна;
  сервер дахин тооцож `requested` захиалга; захиалгын хоёр талд сонголтын жагсаалт + хөдөлгөөнгүй торт.
- Verify: unit `createCakeOrder` (бүх татгалзал); E2E бүтээж илгээх → тогооч үнийн санал.
- Files: `src/modules/cake-builder/order.ts`, `src/app/b/[slug]/cake/when/*`, захиалгын дэлгэрэнгүй.

## Checkpoint 2

## C6: Хуучин урсгалыг хасах — M
- Acceptance: тооцоолуур, `/b/<slug>/order`, хуучин үнийн хуудас хасагдана; `e2e/db.ts` seed шинэ сонголтоор; бүх E2E шинэ урсгалаар;
  мэдэгдэл «өөрийн торт» (текстийг commit-оос өмнө хэрэглэгчид харуулна).
- Verify: бүх unit, E2E ногоон.

## C7: Хуучин хүснэгт ба эцсийн шалгалт — S
- Acceptance: `CakeSize`/`OptionGroup`/`CakeOption` устгах migration (**хэрэглэгчээс асууж байж**); хүртээмжийн тестэд шинэ хуудсууд; SPEC → implemented.
- Verify: бүх команд, бүх E2E ногоон.

## Checkpoint 3: Complete
