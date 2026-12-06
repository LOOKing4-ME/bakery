# Tasks: identity (V1)

Spec: [SPEC-identity.md](../../SPEC-identity.md) · Plan: [plan.md](plan.md)
Бүх task-д: эхлээд тест (TDD), дуусахад `pnpm lint && pnpm typecheck && pnpm test` ногоон.

---

## Phase 1: Foundation

- [x] **T1: Төслийн суурь** — M
  - Acceptance:
    - `git init`, `corepack enable pnpm`; Next.js 15 + TS strict + Tailwind + ESLint
    - `docker-compose.yml` (Postgres 16, `bakery_dev` + `bakery_test`), Prisma init, `src/lib/db.ts`
    - `src/lib/env.ts` zod-оор env шалгана (`DATABASE_URL`, `DATA_ENCRYPTION_KEY`, ...); `.env.example`, `.gitignore`-д `.env`
    - Vitest (unit + integration config, test DB rollback helper), Playwright тохиргоо; scripts: dev, build, lint, typecheck, test, test:e2e, db:seed, cli
  - Verify: `docker compose up -d db && pnpm prisma migrate dev && pnpm test && pnpm build` ногоон; нэг smoke тест
  - Files: `package.json`, `docker-compose.yml`, `prisma/schema.prisma`, `src/lib/{db,env}.ts`, `vitest.config.ts`, `playwright.config.ts`
  - Deps: —

- [x] **T2: Нийтлэг primitives** — M
  - Acceptance:
    - `Result` (`ok`/`err`); argon2id `hashSecret`/`verifySecret`
    - AES-256-GCM `encrypt`/`decrypt` (`v1:` формат), буруу түлхүүр/эвдэрсэн өгөгдөлд алдаа
    - Postgres rate limiter `consume(key, limit, windowSec)` (`RateLimit` хүснэгт)
    - `SmsSender`/`EmailSender` интерфэйс + console + in-memory fake
  - Verify: unit (hash, crypto round-trip) + integration (rate limit window) тест
  - Files: `src/lib/{result,hash,crypto,rate-limit,sms,email}.ts` + тестүүд, `prisma/schema.prisma`
  - Deps: T1

### Checkpoint A
- [x] Бүх тест, build ногоон · argon2 Windows дээр ажилласан · хүнээр хянуулах

---

## Phase 2: Нэвтрэлт

- [x] **T3: Имэйлээр бүртгүүлэх / нэвтрэх / гарах** — M
  - Acceptance:
    - `User`, `Session` схем; бүртгэл (давхар имэйл case-insensitive татгалзана), login (1 IP 15 минутад >10 бол хаана), logout
    - Session: 32 байт токен, DB-д hash, `httpOnly/Secure/SameSite=Lax`, login бүрт шинэ токен, 30 хоног
    - `/register`, `/login` хуудас (Монгол UI)
  - Verify: integration тест (register/login/logout, rate limit, хугацаа дууссан session); гараар браузерт бүртгүүлж нэвтрэх
  - Files: `src/modules/identity/{session,register,login}.ts` + тест, `src/app/(public)/{register,login}/page.tsx`, `prisma/schema.prisma`
  - Deps: T2

- [x] **T4: Эрхийн guard-ууд + admin seed** — S
  - Acceptance:
    - `getCurrentUser`, `requireUser`, `requireRole` — role-ийг тооцоолно; `/dashboard/*`, `/admin/*` хамгаалагдсан
    - `pnpm db:seed` admin үүсгэнэ (env-ээс имэйл/нууц үг); вэбээр admin болох зам байхгүй
    - `src/modules/identity/index.ts` нийтийн интерфэйс
  - Verify: integration тест (эрхгүй → 403/redirect); seed дахин ажиллуулахад давхардахгүй
  - Files: `src/modules/identity/{guards,index}.ts` + тест, `src/middleware.ts`, `scripts/seed.ts`
  - Deps: T3

- [x] **T5: Нууц үг сэргээх** — S
  - Acceptance:
    - Токен нэг удаагийн, 30 минут, DB-д hash; ашигласны дараа тухайн хэрэглэгчийн бүх session устна
    - Бүртгэлгүй имэйлд ч ижил хариу (задруулахгүй); rate limit
  - Verify: integration тест (хугацаа дууссан, дахин ашигласан токен, session хүчингүй); fake email-ээс линк авч гараар шалгах
  - Files: `src/modules/identity/password-reset.ts` + тест, `src/app/(public)/{forgot,reset}/page.tsx`, `prisma/schema.prisma`
  - Deps: T4

- [x] **T6: Утас + SMS OTP** — M
  - Acceptance:
    - `normalizePhone`: `88112233`, `8811 2233`, `+97688112233` → `+97688112233`; буруу дугаар татгалзана
    - `OtpChallenge`: 6 орон, hash, 5 минут, 5 оролдлого, 60 сек завсар, дугаарт цагт ≤5; шинэ дугаар бол нэр асууж бүртгэнэ
    - Бүртгэл байгаа эсэхийг хариугаар задруулахгүй
  - Verify: unit (normalize) + integration (бүх хязгаар, fake clock); fake SMS-ээр гараар нэвтрэх
  - Files: `src/modules/identity/{phone,otp}.ts` + тест, `src/app/(public)/login/phone/page.tsx`, `prisma/schema.prisma`
  - Deps: T4

### Checkpoint B
- [x] Имэйл ба утсаар бүртгүүлж/нэвтэрч/гарах, нууц үг сэргээх ажилладаг · хүнээр хянуулах
  - Хянахад өөрчлөлт гарсан (spec rev 4): OTP зөвхөн бүртгэлд, нэвтрэлт нууц үгээр → T6b.

- [x] **T6b: OTP-ээр баталгаажсан бүртгэл + нууц үгээр нэвтрэлт (spec rev 4)** — M
  - Acceptance:
    - Бүртгэл: нэр + утас + нууц үг (+ имэйл) → OTP → зөв код орсны дараа л хэрэглэгч үүснэ; давхар утас/имэйл татгалзана
    - Нэвтрэлт: утас эсвэл имэйл + нууц үг; OTP-ээр нэвтрэх, имэйлээр бүртгүүлэх, имэйл холбоосоор сэргээх замуудыг хасна
    - Сэргээх: утас → OTP → код + шинэ нууц үг → бүх session хүчингүй; бүртгэлгүй дугаар ялгагдахгүй
    - 60 секундын дахин илгээх хязгаар хэрэглэгч байгаа эсэхээс үл хамаарна (cooldown хүснэгт)
  - Verify: integration (бүртгэл, нэвтрэлт, сэргээх, хязгаарууд) + E2E (бүртгэл → гарах → утсаар/имэйлээр нэвтрэх; сэргээх)
  - Files: `src/modules/identity/{otp,register,login,password-reset,actions}.ts` + тест, `src/app/(public)/*`, `prisma/schema.prisma`, `e2e/*`
  - Deps: T6

---

## Phase 3: Бэйкер

- [x] **T7: Бэйкер нээх (алхам 1)** — S
  - Acceptance:
    - `Bakery` схем (`draft|pending|approved|suspended`); нэр, slug, утас → `draft`, хэрэглэгч baker болно
    - Slug `^[a-z0-9-]{3,40}$`, давхардал + хориглосон үг (admin, api, dashboard, b, login, ...) татгалзана; нэг хэрэглэгч ≤1
    - `requireBakeryOwner`; `/dashboard/bakery/new` хуудас
  - Verify: unit (slug) + integration (давхар, 2 дахь бэйкер, өөр эзэн 403)
  - Files: `src/modules/identity/{bakery,slug}.ts` + тест, `src/app/dashboard/bakery/new/page.tsx`, `prisma/schema.prisma`
  - Deps: T4

- [x] **T8: Бэйкерийн профайл + данс (алхам 2)** — M
  - Acceptance:
    - Хаяг, хуулийн төрөл, регистр (хувь хүн: 2 кирилл + 8 цифр; ХХК: 7 цифр), банк, данс (IBAN mod-97 эсвэл дотоод), эзэмшигч
    - Дансыг шифрлэж + `accountLast4`; UI-д `•••• 1234`; бүгд бөглөгдвөл `draft → pending`
    - Данс солиход `bankVerified=false`
  - Verify: unit (регистр, IBAN) + integration (DB-д ил данс байхгүйг шалгах, төлөвийн шилжилт)
  - Files: `src/modules/identity/{bakery-profile,register-no,iban}.ts` + тест, `src/app/dashboard/bakery/profile/page.tsx`
  - Deps: T7

- [x] **T9: `bakery:approve` CLI + `getBakeryPayoutAccount`** — S
  - Acceptance:
    - `pnpm cli bakery:approve <slug>`: профайл дутуу/`draft` бол татгалзана; данс эзэмшигч, регистрийг харуулж баталгаажуулалт асуугаад `approved` + `bankVerified=true`
    - `getBakeryPayoutAccount` тайлсан данс буцаана (зөвхөн `index.ts`-ээр, payments-д зориулсан)
  - Verify: integration тест; CLI-г гараар ажиллуулах
  - Files: `scripts/cli.ts`, `src/modules/identity/{approve,payout-account}.ts` + тест, `index.ts`
  - Deps: T8

- [x] **T10: E2E + coverage gate** — S
  - Acceptance:
    - Playwright: имэйл бүртгэл → бэйкер нээх → профайл → `pending`; OTP нэвтрэлт (fake SMS); эрхгүй хандалт 403
    - Vitest coverage threshold `src/modules/identity` ≥ 85%
  - Verify: `pnpm test:e2e && pnpm test -- --coverage && pnpm build`
  - Files: `e2e/identity.spec.ts`, `vitest.config.ts`
  - Deps: T5, T6, T9

### Checkpoint C: Complete
- [x] SPEC-identity.md Success Criteria 1–8 бүгд хангагдсан · бүх команд ногоон · хүнээр хянуулах
