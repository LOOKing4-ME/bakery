# Implementation Plan: design-v2

Source spec: [SPEC-design-v2.md](../../SPEC-design-v2.md) · Module map: [CAPABILITY-MAP.md](../../CAPABILITY-MAP.md)
Өмнөх модуль: [site-design](../site-design/plan.md) (дууссан) · Статус: complete (2026-11-28)

## Overview
Эхлээд token, фонт, бараан горим, доод цэс (бүх хуудас нэг дор шинэ өнгөтэй болно). Дараа нь «Санал болгож буй»-н өгөгдөл ба
админы хуудас, дараа нь шинэ нүүр (хайлт → карусель), бусад хуудсууд урсгалаар нь, эцэст нь хөдөлгөөн, E2E, цэвэрлэгээ.
Task бүрийн дараа сайт ажиллагаатай; шинэ дэлгэцийн зургийг (гэрэл, бараан) хэрэглэгчид үзүүлнэ.

## Architecture Decisions
1. **Token нэрс хэвээр, утга солигдоно.** `globals.css` `@theme`-ийн одоогийн нэрс (`page`, `surface`, `ink`, `muted`, `brand` …)
   шинэ утгатай болж, `html.dark` дээр дахин тодорхойлогдоно. Хуудсуудын ангилал бараг хөдлөхгүй; site-design-ийн token тест шинэ утгаар.
2. **Бараан горим:** `layout.tsx` `theme` cookie-г уншиж `<html class>` тавина (`light` / `dark` / байхгүй бол `prefers-color-scheme` CSS-ээр).
   Switch нь жижиг server action (cookie, 1 жил). JS-гүй ч зөв өнгөөр гарна.
3. **Дэвсгэр** эхлээд зөвхөн CSS gradient-ээр (зураггүй, 0 KB). Mockup-тай хангалттай ойртохгүй бол `public/`-д ≤ 60 KB webp (spec-ийн хүрээнд).
4. **Featured** нь `storefront` модульд: `src/modules/storefront/featured.ts` (цэвэр дүрэм + Prisma). Нүүр нийтлэгдсэн, зурагтай эсэхийг
   query дотроо шүүнэ (нэг query, N+1-гүй). Админ үйлдэл `AdminAction`-д (bakeryId заавал тул тохирно).
5. **Карусель** нэг client component, CSS 3D transform; JS-гүй / reduced-motion үед хэвтээ scroll-snap жагсаалт.
6. **Товчны нэр, `data-testid`, route, server action, форм нэрс хөндөхгүй** — E2E хамгаалалт.
7. **Админы бусад хуудас хуучнаараа** (`admin-design` хүртэл); зөвхөн шинэ featured хуудас, утасны самбар шинэ харагдацаар.

## Task List
Дэлгэрэнгүй: [todo.md](todo.md)
- [x] V1: Token v2, Manrope, дэвсгэр, бараан горим (cookie) — M
- [x] V2: Нийтлэг компонент, хөвөгч доод цэс (4 товч + хонх), тогоочийн цэс — M
- [x] V3: Featured өгөгдөл ба дүрэм (migration, `featured.ts`, audit) — M
- [x] V4: Админ: «Санал болгож буй» (PC + утас), утасны админ самбар — M

### Checkpoint 1 — хэрэглэгч шинэ өнгө, бараан горим, админы хуудсыг localhost дээр үзнэ
- [x] V5: Нүүр: толгой, хайлтын санал, 3 шүүлтүүр, жагсаалт, гүйлгэхэд нуугдах — M
- [x] V6: Нүүр: «Санал болгож буй» карусель — M
- [x] V7: Бэйкерийн хуудас, бүтээгдэхүүн — M
- [x] V8: Захиалгууд, төлбөр, мэдэгдэл, профайл (бараан switch), бэйкери нээх, нэвтрэх — M

### Checkpoint 2 — захиалагчийн тал бүтэн, хоёр горимд
- [x] V9: Тогоочийн самбар ба дэд хуудсууд — M
- [x] V10: Хөдөлгөөн, E2E, хүртээмж (хоёр горим), Nunito/хуучин утга цэвэрлэх — M

### Checkpoint 3: Complete — Success Criteria 1–5, хэрэглэгч баталсан

## Risks and Mitigations
| Risk | Impact | Mitigation |
|---|---|---|
| Хагас тунгалаг (`rgba`) surface дээр контраст унах | High | V1-д token тест хоёр горимд контраст тооцно; бүтэн өнгөтэй fallback |
| Cookie унших нь кэшлэгдсэн хуудсыг dynamic болгох | Med | Хуудсууд аль хэдийн session уншдаг; build-ийн static/dynamic жагсаалтыг V1-д харьцуулна |
| `backdrop-filter` хуучин утсанд удаан / дэмжихгүй | Med | Тунгалаг биш fallback өнгө; blur ≤ 20px |
| 3D карусель гар, дэлгэц уншигчид хүрэхгүй | Med | Товч, цэгүүд жинхэнэ `<button>`; reduced-motion/JS-гүй үед энгийн жагсаалт |
| Featured бэйкери хаагдсан ч нүүрэнд гарах | High | Дүрэм query дотор; unit тест хаагдсан/зураггүй тохиолдлоор |
| Товчны нэр солигдож E2E эвдрэх | Med | Нэрс хэвээр; заавал солигдвол тестэд тусгаж, сулруулахгүй |

## Open Questions
Байхгүй.
