# Spec: identity — V1

Статус: approved (rev 3, 2026-11-18) · Module id: `identity` · Хамаарал: —

## Objective
Хэрэглэгчийг бүртгэж нэвтрүүлэх, эрхийг тодорхойлох, бэйкер нээх. Бусад модуль хэрэглэгч, эрх,
бэйкерийн эзэмшлийг зөвхөн энэ модулиас асууна.

**Эрх:** бүгд `customer`; бэйкертэй бол `baker`; `admin` зөвхөн seed-ээр үүснэ.

**Нэвтрэлт:** имэйл + нууц үг (имэйлээр сэргээнэ) **эсвэл** утас + SMS OTP. Нэг бүртгэлд аль нэг нь.

**Бэйкер нээх — 2 алхам:**
1. **Нээх:** нэр, slug (`/b/<slug>`), утас → бэйкер `draft` төлөвтэй үүсч, хэрэглэгч baker болно.
2. **Профайл бөглөх (самбараас):** хаяг, хувь хүн/ХХК, регистр, банк, дансны дугаар (IBAN эсвэл дотоод),
   данс эзэмшигчийн нэр → бүгд бөглөгдсөн үед `pending` болж админы шалгалт хүлээнэ.

Админ (V1-д CLI) данс эзэмшигч регистртэй таарч байгааг гараар шалгаад `approved` болгоно.
Зөвхөн `approved` бэйкер олон нийтэд харагдана. Данс солиход `bankVerified=false` болж дахин шалгагдана.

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
pnpm lint && pnpm typecheck && pnpm test && pnpm test:e2e && pnpm build
pnpm cli bakery:approve <slug>        # данс шалгаад батлах (V1 түр)
```

## Project Structure
```
src/app/(public)/       → нэвтрэх, бүртгүүлэх, OTP, нууц үг сэргээх
src/app/dashboard/      → боовчны самбар (бэйкер нээх, профайл)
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
(бүртгэл → бэйкер нээх → профайл → pending; OTP нэвтрэлт; эрхгүй хандалт). Модулийн coverage ≥ 85%, TDD.

## Boundaries
- **Always:** commit-оос өмнө lint/typecheck/test; нууц үг, OTP-г hash-лах; дансны дугаарыг шифрлэх, зөвхөн
  сүүлийн 4 оронг харуулах; эрхийг server талд шалгах; нэвтрэлт, OTP, нууц үг сэргээхэд rate limit.
- **Ask first:** шинэ dependency, схемийн migration, нэвтрэх арга нэмэх, SMS/имэйл үйлчилгээ үзүүлэгч сонгох.
- **Never:** нууц, токен, тайлсан данс, `.env`-г commit/log хийх; admin-ыг вэбээр бүртгүүлэх;
  `getBakeryPayoutAccount`-ыг payments-ээс өөр газар дуудах; тест алгасах/устгах.

## Success Criteria
1. Имэйлээр бүртгүүлж нэвтэрнэ; давхар имэйл (том/жижиг үсэг ялгаагүй) татгалзана.
2. `88112233`, `+97688112233`, `8811 2233` нэг хэрэглэгч; OTP 5 минут, 5 оролдлого, 60 секундын завсар.
3. Нууц үг сэргээх токен нэг удаагийн, 30 минут; ашигласны дараа бусад session хүчингүй.
4. Бэйкер нээхэд зөвхөн нэр, slug, утас шаардана; нэг хэрэглэгч ≤ 1 бэйкер; slug давхардах/хориглосон үг татгалзана.
5. Профайл бүрэн бөглөгдөөгүй бэйкерийг `bakery:approve` татгалзана; регистр хуулийн төрөлтэйгээ таарахгүй,
   эсвэл IBAN checksum буруу бол хадгалахгүй.
6. DB-д дансны дугаар ил текстээр байхгүй; данс солиход `bankVerified=false`.
7. `requireRole` / `requireBakeryOwner` эрхгүй хэрэглэгчид 403.
8. Бүх команд ногоон, coverage ≥ 85%.

## Out of Scope (Deferred)
Google/Facebook нэвтрэлт · имэйл+утас холбох · имэйл verify · дансыг банкны API-аар шалгах ·
бэйкерт олон ажилтан · олон бэйкер эзэмших · админ вэб UI (`platform-admin`) · түлхүүр rotation · 2FA.

## Open Questions
1. SMS үйлчилгээ үзүүлэгч — production-оос өмнө сонгоно (тэр хүртэл console sender).
