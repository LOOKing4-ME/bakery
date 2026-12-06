# Implementation Plan: site-design

Source spec: [SPEC-site-design.md](../../SPEC-site-design.md) · Module map: [CAPABILITY-MAP.md](../../CAPABILITY-MAP.md)
Өмнөх модуль: [platform-admin](../platform-admin/plan.md) (дууссан) · Статус: approved (2026-11-23)

## Overview
Эхлээд token, фонт, нийтлэг компонент, доод цэс. Дараа нь захиалагчийн хуудсуудыг урсгалаар нь (нүүр → бэйкери → захиалга → төлбөр →
мэдэгдэл, профайл), дараа нь тогоочийн тал, эцэст нь шилжилтийн хөдөлгөөн ба бүрэн E2E. Task бүрийн дараа сайт ажиллагаатай,
шинэ хуудасны зургийг хэрэглэгчид үзүүлнэ.

## Architecture Decisions
1. **Token нь Tailwind 4 `@theme`-д** (`bg-brand`, `text-ink` …). Хуучин ангиллыг хуудас хуудсаар нь солино; нэг дор find/replace хийхгүй.
2. **Нийтлэг компонент `src/components/ui/`**, анхдагчаар server component; `Sheet` нь native `<dialog>` (focus, Esc хөтчөөс).
3. **Дүрэм хөдлөхгүй.** Энэ модуль `src/modules/**`-аас зөвхөн `storefront/discovery` (хайлт, шүүлтүүр, зураг, од), бэйкери нээх
   (`deliveryWanted`) хоёрыг өөрчилнө.
4. **Нүүрний өгөгдөл тогтмол тооны query-гээр:** бэйкериуд, тэдний бүтээгдэхүүний зураг, нуугдсан зураг, одны дундаж тус бүр нэг query.
5. **Гүйлгэхэд уусах** — зөвхөн `transform`/`opacity`, боломжтой бол CSS scroll timeline, үгүй бол нэг жижиг client hook; JS-гүй үед дээд хэсэг энгийнээр гүйнэ.
6. **Шилжилт** — `document.startViewTransition`-ийг ашигласан өөрийн жижиг холбоос/hook. Next-ийн `experimental.viewTransition`-д
   найдахгүй (туршилтын). D9-ийн эхэнд туршиж, navigation эвдэх бол шилжилтийг CSS орох хөдөлгөөн болгож багасгаад хэрэглэгчид хэлнэ.
7. **Admin хуучнаараа.** `admin-design` хүртэл амбер ангилал зөвхөн `src/app/admin`-д үлдэнэ.

## Task List
Дэлгэрэнгүй: [tasks/todo.md](todo.md)
- [x] D1: Token, Nunito, нийтлэг компонент, доод цэс — M
- [x] D2: Нүүрний өгөгдөл (хайлт, олон шүүлтүүр, зураг, од) — M
- [x] D3: Нүүр хуудас — M

### Checkpoint 1 — хэрэглэгч нүүрийг localhost дээр үзнэ
- [x] D4: Бэйкерийн хуудас — M
- [x] D5: Захиалгын маягтууд, нэвтрэх/бүртгүүлэх/нууц үг — M
- [x] D6: Захиалгууд, чат, маргаан, төлбөрийн цонх — L (2 commit: жагсаалт+дэлгэрэнгүй, төлбөр)
- [x] D7: Мэдэгдэл, `/profile`, бэйкери нээх (`deliveryWanted`) — M

### Checkpoint 2 — захиалагчийн тал бүтэн
- [x] D8: Тогоочийн самбар ба дэд хуудсууд — L (2 commit: самбар+захиалга, storefront тохиргоо)
- [x] D9: Хөдөлгөөн — M
- [x] D10: E2E, хүртээмж, үлдсэн ангилал цэвэрлэх — M

### Checkpoint 3: Complete — Success Criteria 1–5 хангагдсан, хэрэглэгч баталсан (2026-11-24)

## Risks and Mitigations
| Risk | Impact | Mitigation |
|---|---|---|
| Загвар солихдоо төлбөр/захиалгын үйлдлийг эвдэх | High | Server action, форм нэрс хөндөхгүй; task бүрт холбогдох E2E; D10-д бүгд |
| View Transitions ба App Router зөрчилдөх | Med | D9-ийн эхэнд туршилт; дэмжихгүй бол энгийн навигац |
| Картын зураг дата их идэх | Med | Эхний зургаас бусдыг харагдсан үед; ≤ 5; `sizes` зөв |
| Тогтсон товч + доод цэс агуулга дарах | Med | Нэг нийтлэг доод зайн token; 375px E2E |
| Nunito татахад build интернэт шаардах | Low | Татаж чадахгүй бол фонтын файлыг `next/font/local`-оор (асууж байж) |

## Open Questions
Байхгүй.
