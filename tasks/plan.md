# Implementation Plan: bakery-admin (V1)

Source spec: [SPEC-bakery-admin.md](../SPEC-bakery-admin.md) · Module map: [CAPABILITY-MAP.md](../CAPABILITY-MAP.md)
Өмнөх модулиуд: [identity](identity/plan.md), [storefront](storefront/plan.md) (дууссан)
Статус: approved (2026-11-18)

## Overview
`/admin` вэб хэсэг: шалгах дараалал, бэйкерийн дэлгэрэнгүй, батлах / данс дахин баталгаажуулах, түр хаах (шалтгаан + SMS),
дахин нээх, зураг нуух / буцааж харуулах, audit log. Бэйкерийн төлөвийг `identity`, зургийг `storefront` хариуцах тул
эхлээд тэдгээрт шинэ интерфэйс нэмж, дараа нь `bakery-admin` модуль ба хуудсуудыг хийнэ. CLI-д `admin:add/remove` нэмнэ.

## Architecture Decisions
1. **Audit нэг транзакцид.** `identity`/`storefront`-ийн шинэ өөрчлөх функцууд сонголтот `tx` (Prisma transaction client)
   хүлээн авна. `bakery-admin` нь `db.$transaction(async tx => { identityFn(..., tx); recordAction(tx, ...) })` хийж,
   үйлдэл ба audit мөр хамт бичигдэнэ эсвэл хамт бүтэлгүйтнэ.
2. **SMS транзакцийн дараа.** SMS-ийг commit амжилттай болсны дараа илгээнэ (rollback болсон үйлдлийн тухай SMS очихгүй).
   SMS бүтэлгүйтвэл үйлдлийг буцаахгүй, log-д үлдээнэ.
3. **Нуусан зураг = `HiddenImage` хүснэгт** (key-ээр). `/media` route, нийтийн бүх query (лого, нүүр, портфолио,
   бүтээгдэхүүн, нүүр хуудасны карт) энэ key-үүдийг алгасна. Эзний самбар нуусан зургийг "Админ нуусан" гэж харуулна.
   Эзэн зургийг устгахад `HiddenImage` мөр мөн устна.
4. **Суспенд дахь шалтгаан** `Bakery.suspendedReason`. Дахин нээхэд: профайл бүрэн бол `approved`, эс бөгөөс `pending`.
5. **Админ хуудаснаас урьдчилан харах:** `/b/<slug>` админд ямар ч төлөвт харагдана (эзний preview-тэй ижил тууз).

## Dependency graph
```
A1 identity: suspend/unsuspend/list + SMS ─┐
A2 storefront: hidden images ──────────────┼→ A3 bakery-admin: audit + actions ─→ A4 queue page ─→ A5 detail page ─→ A7 E2E + gate
A6 CLI admin:add/remove (бие даасан) ───────┘
```

## Task List
Дэлгэрэнгүй: [tasks/todo.md](todo.md)

### Phase 1: Суурь интерфэйсүүд
- [x] A1: identity — түр хаах / дахин нээх / админ жагсаалт + SMS + эзний самбарын тууз
- [x] A2: storefront — зураг нуух (`HiddenImage`), нийтийн query ба `/media` шүүлт, эзэнд тэмдэг

### Checkpoint A
### Phase 2: Админ модуль ба хуудсууд
- [x] A3: bakery-admin — `AdminAction` audit + админ action-ууд (транзакцтай)
- [x] A4: `/admin` дараалал, хайлт, төлвийн шүүлт, хуудаслалт
- [x] A5: `/admin/bakeries/<slug>` дэлгэрэнгүй, үйлдлүүд, зургууд, түүх

### Checkpoint B
### Phase 3
- [x] A6: CLI `admin:add` / `admin:remove` (сүүлийн admin-ыг хамгаална)
- [x] A7: E2E journey + `bakery-admin` coverage ≥ 85%

### Checkpoint C: Complete — шалгуур 1–8 хангагдсан (2026-11-18), хэрэглэгч баталсан

## Risks and Mitigations
| Risk | Impact | Mitigation |
|---|---|---|
| Нуусан зураг аль нэг query-д алдагдах | High | Нийтийн query бүрт тест + E2E-д HTML ба `/media` шалгах |
| Үйлдэл бичигдээд audit бичигдэхгүй байх | Med | Нэг транзакц; integration тест rollback-ыг шалгана |
| SMS алдаа үйлдлийг саатуулах | Low | Транзакцийн дараа, алдааг log хийгээд үргэлжлүүлнэ |
| Admin эрхгүй хүн action дуудах | High | Action бүр `requireRole("admin")`; тест бүх action-д 403 |

## Open Questions
— (spec-ийн асуултууд шийдэгдсэн)
