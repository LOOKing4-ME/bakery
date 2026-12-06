# Tasks: custom-order (V1)

Spec: [SPEC-custom-order.md](../../SPEC-custom-order.md) · Plan: [plan.md](plan.md)
Бүх task-д: эхлээд тест (TDD), дуусахад `pnpm lint && pnpm typecheck && pnpm test` ногоон.

---

## Phase 1: Суурь

- [x] **O1: Загварууд, урьдчилгааны тохиргоо, хувийн сан** — M
  - Acceptance:
    - Migration: `Order` (+ `code @unique`, `depositDueAt`), `OrderItem`, `Quote`, `OrderEvent`, `OrderMessage`, `OrderRead`;
      enum `OrderKind`, `OrderStatus`, `Fulfillment`; индексүүд (`bakeryId,status`, `customerId,createdAt`)
    - `StorefrontProfile.depositPercent Int @default(50)`; хүргэлтийн тохиргооны формд талбар, 50–100 шалгалт
    - `imageStore("private")` → `PRIVATE_UPLOAD_DIR` (анхдагч `.uploads-private`, gitignore, E2E setup цэвэрлэнэ);
      `/media` зөвхөн нийтийн санг уншина
    - Захиалгын `code` үүсгэгч (8 тэмдэгт, андуурагдах тэмдэгтгүй алфавит, давхцвал дахин)
  - Verify: unit (code), integration (depositPercent хязгаар), `/media` private key-д 404
  - Files: `prisma/schema.prisma`, `src/lib/images/store.ts`, `src/lib/env.ts`, `src/modules/storefront/fulfillment.ts` + форм, `src/modules/custom-order/code.ts`
  - Deps: —

- [x] **O2: Төлвийн машин (цэвэр)** — S
  - Acceptance:
    - `transition(order, actor, command, now)` — spec-ийн диаграммын бүх зөвшөөрөгдөх/үл зөвшөөрөгдөх шилжилт
      (`quote`, `requote`, `decline`, `accept`, `cancel`, `acceptProducts`, `expire`), хэн хийж болох (хэрэглэгч/тогооч/систем)
    - `depositFor(total, percent)` = ⌈total × percent / 100⌉; `balance`
    - `earliestDate(now, leadDays)` UB цагаар; `isDue(order, now)` (огноо өнгөрсөн эсвэл `depositDueAt` өнгөрсөн)
    - `chatOpen(order, now)` — хаагдсанаас хойш 7 хоног
  - Verify: хүснэгтэн unit тест, UB шөнө дундын хил
  - Files: `src/modules/custom-order/{state,rules}.ts` + тест
  - Deps: O1 (enum-ууд)

### Checkpoint A: Суурь
- [x] Тест, lint, typecheck ногоон; migration ба schema ялгаагүй (`migrate diff`; `reset` Prisma-аас зөвшөөрөл шаардсан тул ажиллуулаагүй); хувийн зураг `/media`-д 404

## Phase 2: Custom тортын урсгал

- [x] **O3: Custom хүсэлт илгээх** — M
  - Acceptance:
    - `createCustomOrder(customerId, slug, input)`: нэвтэрсэн, бэйкери `approved`, өөрийнх биш; сонголтыг серверт
      дахин тооцож snapshot; огноо ≥ өнөөдөр + `minLeadDays`; хүргэлтийн дүүрэг жагсаалтад; зураг ≤ 5 (хувийн сан);
      тайлбар ≤ 2000; rate limit 5/цаг; `OrderEvent(→ requested)`; commit-ийн дараа тогоочид SMS
    - `identity`: `notifyUser(userId, text)`, `notifyBakeryOwner(bakeryId, text)` (баталгаажсан утас, алдааг log)
    - `/b/<slug>/order?size=…&opt=…` форм (тооцоолуураас урьдчилан бөглөгдсөн); тооцоолуурын "Захиалах — удахгүй" → холбоос;
      нэвтрээгүй бол `/login?next=…`; амжилттай бол `/orders/<code>`
  - Verify: integration (клиентийн үнийг үл тоох, бүх татгалзал, snapshot, SMS), action тест (нэвтрээгүй → login)
  - Files: `src/modules/custom-order/{create,actions,index}.ts` + тест, `src/modules/identity/notices.ts`, `src/app/b/[slug]/order/*`, `src/app/b/[slug]/calculator.tsx`
  - Deps: O1, O2

- [x] **O4: Хэрэглэгчийн захиалгын хуудсууд** — M
  - Acceptance:
    - `loadOrderFor(viewer, code)` — оролцогч биш бол `null`; lazy expiry энд
    - `/orders` (шинэ нь эхэнд, төлөвийн шошго), `/orders/<code>` (snapshot, огноо, хүргэлт, санал: нийт/урьдчилгаа/үлдэгдэл,
      `OrderEvent` түүх, загварын зургууд); толгойн цэсэнд "Миний захиалга"
    - `/orders/media/<key>` — тухайн захиалгын зураг бол оролцогчид, `private, no-store`; бусдад 404
  - Verify: IDOR integration (өөр хэрэглэгч, өөр тогооч → 404 хуудас ба media), expiry жагсаалт/дэлгэрэнгүйд
  - Files: `src/modules/custom-order/{access,queries}.ts` + тест, `src/app/orders/**`, `src/app/layout.tsx`/толгой
  - Deps: O3
  - Тэмдэглэл: O3-ын алдаа засагдсан — React 19 form reset нь controlled `<select>`-ийг DOM дээр "Сонгоогүй" болгож,
    дэлгэцийн үнэ ба серверт очих сонголт зөрдөг байсан; форм одоо onSubmit + transition-оор илгээнэ (зураг ч хадгалагдана).
    Бэйкерийн эзэн `/orders/<code>`-д 404 — өөрийн хуудас O5-д.

- [x] **O5: Тогоочийн inbox ба санал** — M
  - Acceptance:
    - `/dashboard/orders` — табууд *Шинэ · Санал илгээсэн · Урьдчилгаа хүлээж буй · Хаагдсан*, тоотой, огноогоор; самбарт холбоос + шинэ тоо
    - `/dashboard/orders/<code>` — дэлгэрэнгүй; `sendQuote(cakePrice, note)` (тооцоолсноос өөр бол note заавал;
      урьдчилгаа = бэйкерийн `depositPercent`; `requested`/`quoted` дээр, шинэ нь `currentQuoteId`), `decline(reason)` (5–500)
    - SMS: санал/шинэчилсэн санал → хэрэглэгч, татгалзсан → хэрэглэгч (шалтгаантай)
  - Verify: integration (шилжилт, note дүрэм, урьдчилгааны тооцоо, бусдын захиалга 404), SMS
  - Files: `src/modules/custom-order/{quote,baker}.ts` + тест, `src/app/dashboard/orders/**`, `src/app/dashboard/page.tsx`
  - Deps: O3 (O4-тэй зэрэг хийж болно)
  - Тэмдэглэл: зэрэг санал илгээхэд deadlock гарч байсан (quote INSERT-ийн FK түгжээ) — эхлээд захиалгын мөрийг guard-тай
    UPDATE-ээр түгжинэ. Тогооч биш хүнд `/dashboard/orders/**` 403 (самбарын бусад хуудастай ижил), өөр тогоочид 404.

- [x] **O6: Зөвшөөрөх, цуцлах, хугацаа** — S
  - Acceptance:
    - `acceptQuote(code, quoteId)` — зөвхөн одоогийн санал; → `awaiting_deposit`, `depositDueAt = now + 24ц`; SMS хоёуланд
    - `cancelOrder(code)` хэрэглэгч (`awaiting_deposit` хүртэл) → SMS тогоочид
    - Expiry: огноо эсвэл `depositDueAt` өнгөрвөл `expired` (`OrderEvent` actor=system); хуудсанд үлдсэн хугацаа
    - Зэрэг "санал шинэчлэх ↔ зөвшөөрөх" — нэг нь л амжилттай
  - Verify: integration (хуучин санал, зэрэг, 24 цагийн хил, огнооны хил), action тест
  - Files: `src/modules/custom-order/{customer,expiry}.ts` + тест, `src/app/orders/[code]/*`
  - Deps: O4, O5
  - Тэмдэглэл: зөвшөөрөх ↔ шинэчлэх уралдааныг 5 давталтаар шалгасан (нэг нь л амжилттай). Хоёр талын хуудсанд урьдчилгааны
    хугацаа, үлдсэн цаг харагдана; бодит төлбөр payments модульд.

### Checkpoint B: Custom торт гараар
- [x] Бүх команд ногоон; dev дээр хэрэглэгч → тогооч → хэрэглэгч урсгал гараар; хэрэглэгч хянах
  - Dev дээр гараар 2026-11-21: хүсэлт → санал (тайлбар шаардсан) → зөвшөөрөх → цуцлах. Олдсон: mn-MN сарыг Ром тоогоор ("XI/22") бичдэг → `src/lib/ub-time.ts`; хаагдсан захиалга дээр "Эцсийн үнийг тогооч санал болгоно" нуусан.

## Phase 3: Бүтээгдэхүүн, чат, баталгаажуулалт

- [x] **O7: Бэлэн бүтээгдэхүүний захиалга** — M
  - Acceptance:
    - `/b/<slug>` бүтээгдэхүүнд тоо (1–20) сонгох → "Захиалах" (нэг бэйкери); `createProductOrder` — зөвхөн `available`
      бүтээгдэхүүн, серверийн үнэ, `OrderItem` snapshot, огноо ≥ өнөөдөр + max(`leadDays`), хүргэлтийн дүрэм O3-тай ижил
    - Тогооч `acceptProducts` → шууд `awaiting_deposit` (+24ц), эсвэл `decline`; SMS
  - Verify: integration (байхгүй/боломжгүй бүтээгдэхүүн, үнэ snapshot, leadDays, хүлээж авах), хуудсууд O4/O5-д бүтээгдэхүүний мөр
  - Files: `src/modules/custom-order/products.ts` + тест, `src/app/b/[slug]/products.tsx`, `src/app/b/[slug]/order/*`, O4/O5 хуудсууд
  - Deps: O6
  - Тэмдэглэл: хүлээж авахад дүнг `Quote` мөр болгон хадгална (payments хоёр төрлийг адил уншина); `/b/<slug>` дээр GET форм → `/b/<slug>/order/products?qty.<id>=n` (JS-гүй, нэвтрэх redirect-ийг даван хадгалагдана); огноо/хүлээн авах хэсэг `order/fields.tsx`-д хуваалцсан.

- [x] **O8: Захиалгын чат** — M
  - Acceptance:
    - `postMessage(viewer, code, body, images)` — ≤ 1000 тэмдэгт, зураг ≤ 3 (хувийн сан), rate limit 30/10 мин,
      хаагдсанаас 7 хоногийн дараа татгалзана; засах/устгахгүй; SMS байхгүй
    - Дэлгэрэнгүй хуудсуудад thread (хуучнаас шинэ), уншихад `OrderRead` шинэчлэгдэнэ; уншаагүй тоо `/orders`, inbox, самбарт
  - Verify: integration (IDOR, урт, 7 хоног, уншаагүй тоо хоёр талд), чатын зураг `/media`-д 404, `/orders/media`-д оролцогчид 200
  - Files: `src/modules/custom-order/chat.ts` + тест, `src/app/orders/[code]/*`, `src/app/dashboard/orders/[code]/*`
  - Deps: O4, O5
  - Тэмдэглэл: уншсан тэмдэг зөвхөн урагшилна (GREATEST); илгээгч өөрийн мессежийг уншсанд тооцогдоно; хуудас 20 сек тутам `router.refresh()` (realtime биш); `/media`-д чатын зураг 404.

- [x] **O9: E2E + coverage gate** — S
  - Acceptance: spec-ийн E2E (тооцоолуур → хүсэлт зурагтай → тогооч SMS/inbox → чат хоёр тийш → өөр үнээр санал →
    зөвшөөрөх → хоёул "Урьдчилгаа хүлээж байна"; бүтээгдэхүүний захиалга → хүлээж авах; бусдын захиалга 404; 375px);
    `src/modules/custom-order/**` coverage ≥ 85% босго
  - Verify: `pnpm test:coverage && pnpm test:e2e && pnpm build`
  - Files: `e2e/order-*.spec.ts`, `e2e/helpers.ts`, `vitest.config.mts`
  - Deps: O6, O7, O8
  - Тэмдэглэл 2026-11-22: `e2e/order-journey.spec.ts`; custom-order coverage 95.3 / 92.7 / 93.3 / 97.5 (stmts/branch/func/lines). E2E 41/41 `--workers=1`; 2 worker-т энэ машин дээр бүртгэлийн алхам timeout (O7-оос өмнөх commit дээр ч адил).

### Checkpoint C: Complete
- [x] SPEC-custom-order.md Success Criteria 1–9 · бүх команд ногоон (E2E --workers=1) · хэрэглэгч баталсан (2026-11-22)
