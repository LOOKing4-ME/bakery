# Implementation Plan: custom-order (V1)

Source spec: [SPEC-custom-order.md](../../SPEC-custom-order.md) · Module map: [CAPABILITY-MAP.md](../../CAPABILITY-MAP.md)
Өмнөх модулиуд: [identity](../identity/plan.md), [storefront](../storefront/plan.md), [bakery-admin](../bakery-admin/plan.md) (дууссан)
Статус: approved (2026-11-18)

## Overview
Хэрэглэгч custom торт (хүсэлт → санал → зөвшөөрөх) болон бэлэн бүтээгдэхүүн захиална; захиалга бүрт чат; захиалга
"Урьдчилгаа хүлээж байна" (24 цагийн хугацаатай) хүртэл явна. Эхлээд өгөгдөл ба төлвийн цэвэр логик, дараа нь
custom тортын урсгалыг хэрэглэгч → тогооч → хэрэглэгч гэсэн босоо зүсмэлүүдээр, сүүлд бүтээгдэхүүн, чат, E2E.

## Architecture Decisions
1. **Төлвийн машин цэвэр функц** (`state.ts`): `(order, actor, command, now) → Result<{ to, effects }>`.
   Шилжилт бүрийг хүснэгтээр тестэлнэ; DB код зөвхөн үүнийг дуудаж, `updateMany where status = from`-оор
   (optimistic) бичиж, `OrderEvent`-ийг нэг транзакцид нэмнэ. Хоёр зэрэг үйлдлээс нэг нь л амжилттай.
2. **Lazy expiry.** Cron байхгүй. Захиалгыг унших/үйлдэл хийх бүрт `expireIfDue(order, now)`: огноо өнгөрсөн эсвэл
   `depositDueAt` өнгөрсөн бол `expired` болгож `OrderEvent` (actor = system) бичнэ. Жагсаалтууд мөн адил.
3. **Үнэ үргэлж сервер дээр.** Хүсэлтэд `storefront.quoteCustomCake`-ээр дахин тооцож snapshot (`estimate` JSON,
   `OrderItem`) хадгална. Санал зөвшөөрөхдөө `quoteId`-гаар тулгана (bakery-admin-ийн `reviewedVersion`-тэй ижил санаа).
4. **Хувийн зураг тусдаа сан.** `imageStore("private")` — `PRIVATE_UPLOAD_DIR` (`.uploads-private`), `/media` үүнийг
   хэзээ ч уншихгүй. `/orders/media/<key>` захиалгын оролцогч эсэхийг шалгаад `no-store`-оор өгнө; бусдад 404.
5. **Эрх = 404.** `loadOrderFor(viewer, code)` хэрэглэгч эсвэл бэйкерийн эзэн (эсвэл admin, зөвхөн унших) биш бол
   `null` → 404. Хуудас, action, media бүгд үүгээр дамжина.
6. **SMS commit-ийн дараа**, `identity`-д шинэ `notifyUser(userId, text)` (баталгаажсан утас; алдааг log). Тогоочид
   `notifyBakeryOwner(bakeryId, text)`. Чатад SMS байхгүй.
7. **Чат = энгийн form + хуудас дахин ачаалах**; уншаагүй тоо `OrderRead.lastReadAt`-аас. Realtime хойшлогдсон.

## Dependency graph
```
O1 schema + deposit setting + private store ─→ O2 state machine (pure) ─┐
                                                                         ├→ O3 custom request ─→ O4 customer pages + media
                                                                         │        └──────────→ O5 тогоочийн inbox + санал ─→ O6 зөвшөөрөх/цуцлах/expiry
                                                                         ├→ O7 бүтээгдэхүүний захиалга (O4, O5-ийн хуудсыг ашиглана)
                                                                         └→ O8 чат (O4, O5-ийн дэлгэрэнгүй хуудсанд)
O6, O7, O8 ─→ O9 E2E + coverage gate
```

## Task List
Дэлгэрэнгүй: [tasks/todo.md](todo.md)

### Phase 1: Суурь
- [x] O1: Prisma загварууд, `depositPercent` тохиргоо, хувийн зургийн сан
- [x] O2: Төлвийн машин, урьдчилгааны тооцоо, огнооны дүрэм, expiry (цэвэр функц)

### Checkpoint A: Суурь — тест ногоон, migration цэвэр

### Phase 2: Custom тортын урсгал
- [x] O3: Хэрэглэгч custom хүсэлт илгээх (`/b/<slug>/order`, тооцоолуурын "Захиалах")
- [x] O4: Хэрэглэгчийн `/orders`, `/orders/<code>`, `/orders/media` (эрх = 404)
- [x] O5: Тогоочийн `/dashboard/orders` inbox, санал илгээх/шинэчлэх, татгалзах
- [x] O6: Хэрэглэгч зөвшөөрөх/цуцлах → `awaiting_deposit`, 24 цаг, `expired`

### Checkpoint B: Custom торт эцэс хүртэл гараар ажиллана — хэрэглэгч хянах

### Phase 3: Бүтээгдэхүүн, чат, баталгаажуулалт
- [x] O7: Бэлэн бүтээгдэхүүний захиалга
- [x] O8: Захиалгын чат (зураг, уншаагүй тоо, 7 хоногийн дүрэм)
- [x] O9: E2E journey + `custom-order` coverage ≥ 85% босго

### Checkpoint C: Complete — SPEC-custom-order Success Criteria 1–9 хангагдсан (2026-11-22), хэрэглэгч баталсан

## Risks and Mitigations
| Risk | Impact | Mitigation |
|---|---|---|
| Хувийн зураг санамсаргүй `/media`-аар гарах | High | Тусдаа директор + `/media` route зөвхөн нийтийн санг уншина; тест: захиалгын key `/media`-д 404 |
| IDOR — бусдын захиалга харах | High | Нэг `loadOrderFor` гарц; хуудас/action/media бүрт IDOR integration тест |
| Зэрэг үйлдэл (санал шинэчлэх ↔ зөвшөөрөх) | Med | `quoteId` тулгалт + `updateMany where status` optimistic шилжилт; зэрэг тест |
| Lazy expiry-г аль нэг замд мартах | Med | Бүх уншилт `loadOrderFor`/`listOrders`-оор дамжина; тест: хугацаа өнгөрсөн захиалга жагсаалт ба дэлгэрэнгүйд `expired` |
| UB цагийн бүс ба огноо | Med | Огноог `Date` (цагийн бүсгүй) хадгалж, "өнөөдөр"-ийг `Asia/Ulaanbaatar`-аар тооцох нэг helper; тест хил дээр |
| SMS зардал / spam | Low | Төлвийн шилжилтэд л SMS; захиалга үүсгэх rate limit (5/цаг/хэрэглэгч), мессеж (30/10 мин) |

## Open Questions
Байхгүй — spec-ийн бүх асуулт шийдэгдсэн.
