# Spec: identity — V1

Статус: approved (rev 4, 2026-11-18 — нэвтрэлтийн урсгал өөрчлөгдсөн) · Module id: `identity` · Хамаарал: —

## Objective
Хэрэглэгчийг бүртгэж нэвтрүүлэх, эрхийг тодорхойлох, бэйкери нээх. Бусад модуль хэрэглэгч, эрх,
бэйкерийн эзэмшлийг зөвхөн энэ модулиас асууна.

**Эрх:** бүгд `customer`; бэйкеритэй бол `baker`; `admin` зөвхөн seed-ээр үүснэ.

**Бүртгэл:** нэр + утас + нууц үг (+ имэйл сонголтоор) → утсанд SMS OTP илгээж баталгаажуулсны дараа л
бүртгэл үүснэ. Вэбээр бүртгүүлсэн хэрэглэгч бүр баталгаажсан утастай.

**Нэвтрэлт:** утас **эсвэл** имэйл + нууц үг (нэг талбарт). OTP-г нэвтрэхэд ашиглахгүй.

**Нууц үг сэргээх:** бүртгэлтэй утсанд OTP → код + шинэ нууц үг → бүх session хүчингүй.
Бүртгэлгүй дугаарт ижил хариу өгнө (код илгээхгүй).

**Бэйкери нээх — 2 алхам:**
1. **Нээх:** нэр, slug (`/b/<slug>`), утас → бэйкери `draft` төлөвтэй үүсч, хэрэглэгч baker болно.
2. **Профайл бөглөх (самбараас):** хаяг, хувь хүн/ХХК, регистр, банк, дансны дугаар (IBAN эсвэл дотоод),
   данс эзэмшигчийн нэр → бүгд бөглөгдсөн үед `pending` болж админы шалгалт хүлээнэ.

Админ (V1-д CLI) данс эзэмшигч регистртэй таарч байгааг гараар шалгаад `approved` болгоно.
Зөвхөн `approved` бэйкери олон нийтэд харагдана. Данс солиход `bankVerified=false` болж дахин шалгагдана.

**Бусад модульд өгөх интерфэйс** (`src/modules/identity/index.ts`):
```ts
getCurrentUser(): Promise<SessionUser | null>
requireUser(): Promise<SessionUser>
requireRole(role: "customer" | "baker" | "admin"): Promise<SessionUser>
requireBakeryOwner(bakeryId: string): Promise<SessionUser>
getBakeryPayoutAccount(bakeryId: string): Promise<PayoutAccount | null>  // зөвхөн payments
```

## Tech Stack
Node 24 LTS · Next.js 15 (App Router) · TypeScript strict · PostgreSQL 16 + Prisma 6 · zod · Tailwind ·
argon2id (нууц үг, OTP) · AES-256-GCM (дансны дугаар) · Vitest + Playwright · pnpm.
Session: өөрийн DB session (санамсаргүй токен cookie-д, DB-д SHA-256 hash) — Auth.js ашиглахгүй,
учир нь Credentials provider DB session дэмждэггүй, харин бид session-ийг серверээс хүчингүй болгох шаардлагатай.
SMS, имэйл нь интерфэйсийн ард; dev/test-д console руу хэвлэнэ.

## Commands
```
pnpm install
docker compose up -d db && pnpm prisma migrate dev && pnpm db:seed
pnpm dev
pnpm lint && pnpm typecheck && pnpm test:coverage && pnpm test:e2e && pnpm build   # test:coverage нь identity ≥ 85%-ийг шаардана
pnpm cli bakery:review <slug>         # бэйкерийн мэдээллийг харах (данс масктай)
pnpm cli bakery:approve <slug>        # шалгаад батлах; данс солигдсон бол дахин баталгаажуулна (V1 түр)
```

## Project Structure
```
src/app/(public)/       → нэвтрэх, бүртгүүлэх, OTP, нууц үг сэргээх
src/app/dashboard/      → тогоочийн самбар (бэйкери нээх, профайл)
src/modules/identity/   → логик + *.test.ts; index.ts цорын ганц нийтийн интерфэйс
src/lib/                → db, env, crypto, sms, email
prisma/  scripts/  e2e/
```

## Code Style
```ts
export async function openBakery(userId: string, input: unknown): Promise<Result<Bakery, "SLUG_TAKEN" | "ALREADY_OWNER">> {
  const data = openBakeryInput.parse(input);           // zod
  if (await db.bakery.findUnique({ where: { ownerId: userId } })) return err("ALREADY_OWNER");
  if (await db.bakery.findUnique({ where: { slug: data.slug } })) return err("SLUG_TAKEN");
  return ok(await db.bakery.create({ data: { ...data, ownerId: userId, status: "draft" } }));
}
```
Гадны оролт бүрийг zod-оор шалгана · хүлээгдэх алдаа `Result` · UI Монголоор, код англиар ·
модуль хооронд зөвхөн `index.ts`-ээр.

## Testing Strategy
Vitest unit (validation, normalize, шифрлэлт) + integration (жинхэнэ Postgres) + Playwright E2E
(OTP-тэй бүртгэл → бэйкери нээх → профайл → pending; нууц үгээр нэвтрэлт; OTP-ээр сэргээх; эрхгүй хандалт).
Модулийн coverage ≥ 85%, TDD.

## Boundaries
- **Always:** commit-оос өмнө lint/typecheck/test; нууц үг, OTP-г hash-лах; дансны дугаарыг шифрлэх, зөвхөн
  сүүлийн 4 оронг харуулах; эрхийг server талд шалгах; нэвтрэлт, OTP, нууц үг сэргээхэд rate limit.
- **Ask first:** шинэ dependency, схемийн migration, нэвтрэх арга нэмэх, SMS/имэйл үйлчилгээ үзүүлэгч сонгох.
- **Never:** нууц, токен, тайлсан данс, `.env`-г commit/log хийх; admin-ыг вэбээр бүртгүүлэх;
  `getBakeryPayoutAccount`-ыг payments-ээс өөр газар дуудах; тест алгасах/устгах.

## Success Criteria
1. Зөв OTP оруулаагүй бол бүртгэл үүсэхгүй; давхар утас, давхар имэйл (том/жижиг үсэг ялгаагүй) татгалзана.
2. `88112233`, `+97688112233`, `8811 2233` нэг хэрэглэгч; утас эсвэл имэйл + нууц үгээр нэвтэрнэ;
   OTP 5 минут, 5 оролдлого, нэг дугаарт 60 секундэд ≤1, цагт ≤5 код.
3. OTP-ээр нууц үг сэргээх нэг удаагийн; ашигласны дараа бүх session хүчингүй; бүртгэлгүй дугаар ялгагдахгүй.
4. Бэйкери нээхэд зөвхөн нэр, slug, утас шаардана; нэг хэрэглэгч ≤ 1 бэйкери; slug давхардах/хориглосон үг татгалзана.
5. Профайл бүрэн бөглөгдөөгүй бэйкерийг `bakery:approve` татгалзана; регистр хуулийн төрөлтэйгээ таарахгүй,
   эсвэл IBAN checksum буруу бол хадгалахгүй.
6. DB-д дансны дугаар ил текстээр байхгүй; данс солиход `bankVerified=false`.
7. `requireRole` / `requireBakeryOwner` эрхгүй хэрэглэгчид 403.
8. Бүх команд ногоон, coverage ≥ 85%.

## Out of Scope (Deferred)
Google/Facebook нэвтрэлт · OTP-ээр (нууц үггүй) нэвтрэх · имэйлээр нууц үг сэргээх · имэйл verify ·
утас солих · дансыг банкны API-аар шалгах ·
бэйкерид олон ажилтан · олон бэйкери эзэмших · админ вэб UI (`bakery-admin`) · түлхүүр rotation · 2FA.

## Open Questions
1. SMS үйлчилгээ үзүүлэгч — production-оос өмнө сонгоно (тэр хүртэл console sender).
