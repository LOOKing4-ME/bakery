# Capability Map: Бэйкерийн custom захиалгын платформ — V1

Статус: батлагдсан (2026-11-18)

Олон тогооч өөрийн дэлгүүрийн хуудсаа нээж, үйлчлүүлэгчдээс арга хэмжээнд зориулсан
custom торт захиалга авдаг, төлбөр нь платформоор (QPay) дамждаг вэб платформ.

Нэр томьёо (UI-д): хүнийг **тогооч**, дэлгүүрийг **бэйкери** гэнэ ("Бэйкери нээх", "Эцсийн үнийг тогооч санал болгоно").
"Боовчин", "бэйкер" гэж бичихгүй.

| Module id | Үүрэг | Хамаарал | Spec |
|---|---|---|---|
| `identity` | Бүртгэл, нэвтрэлт, эрх (customer / baker / admin) | — | [SPEC-identity.md](SPEC-identity.md) |
| `storefront` | Тогоочийн дэлгүүрийн хуудас, бүтээгдэхүүн, суурь үнийн тооцоолуур, хүргэлтийн тохиргоо; танилцуулга (лого, нүүр зураг, бидний тухай) ба өмнөх ажлын портфолио; бэлэн бүтээгдэхүүний каталог | identity | [SPEC-storefront.md](SPEC-storefront.md) |
| `custom-order` | Захиалгын хүсэлт (зураг, огноо, хэмжээ), үнийн санал, бэлэн бүтээгдэхүүний захиалга, захиалгын төлөв, мэдэгдэл | identity, storefront | [SPEC-custom-order.md](SPEC-custom-order.md) |
| `payments` | QPay нэхэмжлэх, урьдчилгаа/үлдэгдэл, webhook, ledger, тогоочид шилжүүлэх | custom-order | [SPEC-payments.md](SPEC-payments.md) |
| `notifications` | Аппын мэдэгдэл (SMS-ийн оронд; SMS зөвхөн OTP), доод цэс + хонх, `/notifications` | identity | [SPEC-notifications.md](SPEC-notifications.md) |
| `bakery-admin` | Админ вэб: шалгагдаж буй бэйкериудын жагсаалт, дэлгэрэнгүй, батлах / данс дахин баталгаажуулах, түр хаах; зохисгүй зураг нуух (CLI-г орлоно) | identity, storefront | [SPEC-bakery-admin.md](SPEC-bakery-admin.md) |
| `reviews` | Хүлээлгэж өгсөн захиалга бүрт 1–5 од, сэтгэгдэл (зураггүй); бэйкерийн хуудсанд дундаж + дарахад жагсаалт; админ нууна | custom-order, storefront, notifications | [SPEC-reviews.md](SPEC-reviews.md) |
| `platform-admin` | Маргаан (бүтэн / хэсэгчилсэн буцаалт, татгалзах), амжилтгүй буцаалт, админы захиалга харах (шилжүүлэг payments-д) | identity, custom-order, payments, notifications | [SPEC-platform-admin.md](SPEC-platform-admin.md) |
| `site-design` | Өнгө, фонт, нийтлэг хэсэг, одоо байгаа хуудсуудын шинэ харагдац | бүх дээрх | [SPEC-site-design.md](SPEC-site-design.md) |
| `design-v2` | Шинэ харагдац (Manrope, ягаан дэвсгэр, бараан горим), шинэ нүүр (хайлт, «Санал болгож буй» карусель), админ санал болгох бэйкери сонгоно | site-design, storefront, bakery-admin | [SPEC-design-v2.md](SPEC-design-v2.md) |
| `cake-builder` | Захиалгат тортны сонголт (тогооч тэмдэглэнэ), 3D торт бүтээх | site-design, storefront, custom-order | [SPEC-cake-builder.md](SPEC-cake-builder.md) |
| `cart-chat` | Бүтээгдэхүүний ангилал, сагс, чатын жагсаалт, "Асуух", 5 товчтой цэс | site-design, storefront, custom-order, notifications | — |
| `admin-design` | Админы бараан самбар (PC, утас) | site-design, bakery-admin, platform-admin | — |

Хийх дараалал: identity → storefront → bakery-admin → custom-order → payments (P1–P5) → **notifications** → payments (P6–P9) → reviews → platform-admin → **site-design → design-v2 → cake-builder → cart-chat → admin-design** (2026-11-23; design-v2 2026-11-27 нэмэгдсэн)

**Сайтын дизайн** (бүх модулийн дараа, 2026-11-22 шийдсэн): модуль бүрийн UI одоогийн Tailwind загвараар (амбер) ажиллагаатай
хийгдэнэ; бүх дэлгэц бэлэн болсны дараа нэг дор дизайн (mockup → батлах → бүх хуудсанд хэрэгжүүлэх) хийнэ. E2E нь товчны нэр,
`data-testid`-аар хайдаг тул загвар солигдоход эвдрэхгүй.

`bakery-admin` нь 2026-11-18-нд `platform-admin`-аас салсан: бэйкери батлах нь зөвхөн `identity`/`storefront`-оос
хамаардаг тул төлбөрийн модулийг хүлээлгүй, платформ нээгдэхээс өмнө вэбээр хийгдэх боломжтой.

## Бүх модульд хамаарах шийдвэрүүд
- Захиалгын суваг: зөвхөн платформын вэбсайт (V1).
- Үнэ: систем суурь үнийг тооцно + тогооч нэмэлт үнийн санал гаргана.
- Төлбөр: QPay, урьдчилгаа + үлдэгдэл. Мөнгө платформоор дамжина. V1-д шимтгэлгүй.
- Хүргэлт: тогооч бүр "очиж авах" / "өөрөө хүргэх"-ээ тохируулна.

## Нээлттэй эрсдэл
- Платформоор мөнгө дамжуулах нь хуулийн зохицуулалт / QPay aggregator гэрээ шаардаж болзошгүй.
  `payments` spec-ээс өмнө шийдэх. Нөөц хувилбар: тогооч бүр өөрийн QPay merchant.
