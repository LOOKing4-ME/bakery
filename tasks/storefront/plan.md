# Implementation Plan: storefront (V1)

Source spec: [SPEC-storefront.md](../../SPEC-storefront.md) · Module map: [CAPABILITY-MAP.md](../../CAPABILITY-MAP.md)
Өмнөх модуль: [tasks/identity/](../identity/plan.md) (дууссан)
Статус: done (2026-11-18) — бүх task, checkpoint хаагдсан

## Overview
Батлагдсан бэйкер бүрт `/b/<slug>` нийтийн хуудас: танилцуулга, портфолио, custom тортын үнийн тооцоолуур,
бэлэн бүтээгдэхүүн, хүргэлтийн нөхцөл. Боовчин бүгдийг `/dashboard/storefront/*`-ээс тохируулна.
Нүүр хуудсанд бэйкерүүдийг дүүрэг, арга хэмжээгээр шүүнэ. Зураг локал дискэнд, `sharp`-аар EXIF арилгаж хадгална.

## Architecture Decisions
1. **Модулийн хил ба `Bakery` хүснэгт.** `Bakery`-г `identity` эзэмшинэ. `storefront`-ийн хүснэгтүүд `bakeryId`-аар
   холбогдоно. Нийтийн жагсаалт, хуудас Prisma relation-оор `Bakery`-гийн **зөвхөн нийтийн баганууд**
   (`id, slug, name, phone, status, address`)-ыг уншина — нэг `PUBLIC_BAKERY_SELECT` тогтмолоор. Регистр, данс,
   эзний мэдээллийг storefront хэзээ ч select хийхгүй (тест шалгана). Эрхийн шалгалт `identity` index-ээр (`requireBakeryOwner`).
2. **Өгөгдлийн загвар.**
   - `StorefrontProfile` (1:1 bakery): about, hours, district, eventTypes[], logoKey, coverKey, minLeadDays,
     pickupEnabled, deliveryEnabled, deliveryFee, deliveryDistricts[].
   - `CakeSize` (name, servings, basePrice, position) · `OptionGroup` (name, multi, position) · `CakeOption` (name, extraPrice).
   - `PortfolioItem` (imageKey, caption, eventType, sizeLabel?, approxPrice?, position).
   - `Product` (name, description, price, available, leadDays, imageKeys[], position).
   - `District`, `EventType` нь Prisma enum. Мөнгө `Int` (₮).
3. **Зураг.** `ImageStore` интерфэйс; V1 `LocalDiskImageStore` (`UPLOAD_DIR`, default `.uploads/`), `/media/<key>`
   route (`Cache-Control: immutable`, key нь санамсаргүй). Upload: эхний байтаар төрөл шалгах → `sharp` WebP ≤1600px,
   metadata арилгах. Server Action-ийн body хязгаарыг 6 MB болгоно (`experimental.serverActions.bodySizeLimit`).
4. **Үнэ.** `quoteCustomCake` цэвэр функц (тохиргоо + сонголт → Quote) + DB-ээс уншдаг wrapper. Клиент тооцоолуур
   ижил цэвэр функцийг ашиглаж шууд дүн харуулна; албан ёсны дүнг сервер дахин тооцно.
5. **Урьдчилан харах.** `/b/<slug>` нь approved бол бүгдэд; бусад төлөвт зөвхөн эзэнд (туузтай), бусдад 404.

## Dependency graph
```
S1 schema + images ─┬→ S2 intro settings ─→ S3 public page ─┬→ S5 pricing UI ─→ S6 calculator
                    │                                      ├→ S7 portfolio
S4 quote logic ─────┘                                      ├→ S8 products
                                                           └→ S9 fulfillment ─→ S10 discovery ─→ S11 E2E + gate
```

## Task List
Дэлгэрэнгүй: [tasks/todo.md](todo.md)

### Phase 1: Суурь
- [x] S1: Storefront схем + ImageStore (локал диск, sharp, /media)
- [x] S2: Танилцуулгын тохиргоо (лого, нүүр зураг, about, цаг, дүүрэг, арга хэмжээ)
- [x] S3: Нийтийн `/b/<slug>` хуудас (танилцуулга) + approved/урьдчилан харах дүрэм

### Checkpoint A
### Phase 2: Үнэ ба агуулга
- [x] S4: Үнийн загвар + `quoteCustomCake` (цэвэр логик)
- [x] S5: Үнийн тохиргооны самбар (хэмжээ, нэмэлтийн бүлэг, хугацаа)
- [x] S6: Нийтийн үнийн тооцоолуур
- [x] S7: Портфолио (upload, удирдах, нийтэд шүүх)

### Checkpoint B
### Phase 3: Бүтээгдэхүүн, хүргэлт, хайлт
- [x] S8: Бэлэн бүтээгдэхүүн (CRUD + нийтэд)
- [x] S9: Хүргэлтийн тохиргоо + `getFulfillment`
- [x] S10: Нүүр хуудасны жагсаалт + шүүлтүүр + хуудаслалт
- [x] S11: E2E journey + storefront coverage ≥ 85%

### Checkpoint C: Complete

## Risks and Mitigations
| Risk | Impact | Mitigation |
|---|---|---|
| `sharp` Windows дээр native суулгалт | Med | Prebuilt binary-тэй; S1-ийн эхэнд шалгана, бүтэлгүйтвэл зогсоож асууна |
| Server Action 1 MB body хязгаар | Med | 6 MB болгоно; клиент талд мөн 5 MB шалгана |
| Нийтийн хуудсаар хувийн мэдээлэл задрах | High | `PUBLIC_BAKERY_SELECT`; HTML-д регистр/данс/эзний утас байхгүйг E2E шалгана |
| Локал диск production-д тохирохгүй | Med | `ImageStore` интерфэйсийн ард; deploy-оос өмнө OQ1 шийднэ |
| Хортой файл (зураг гэж нэрлэсэн) | High | Эхний байт шалгах + sharp дахин encode; эх файлыг хэзээ ч үзүүлэхгүй |

## Open Questions
- Зураг хадгалах production үйлчилгээ (spec OQ1) — S1-ийг хаахгүй, deploy-оос өмнө.
