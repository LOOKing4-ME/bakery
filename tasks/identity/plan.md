# Implementation Plan: identity (V1)

Source spec: [SPEC-identity.md](../../SPEC-identity.md) · Module map: [CAPABILITY-MAP.md](../../CAPABILITY-MAP.md)
Статус: done (2026-11-18) — бүх task, checkpoint хаагдсан

## Overview
Хоосон хавтаснаас Next.js төслийг үүсгэж, `identity` модулийг хэрэгжүүлнэ: имэйл болон утас+OTP нэвтрэлт,
эрхийн шалгалт, нууц үг сэргээх, 2 алхамт бэйкер нээх (данс шифрлэлттэй), админ CLI.
Ажлыг босоо зүсэлтээр (схем + логик + UI + тест нэг дор) хийнэ.

## Орчин (2026-11-18 шалгасан)
- Node v24.13.0 (LTS) — spec-ийн "Node 22"-ыг 24 болгож засна.
- pnpm суугаагүй → `corepack enable pnpm` (Task 1).
- Docker 29 байгаа → Postgres-ийг `docker compose`-оор ажиллуулна. Git байгаа, хавтас repo биш → `git init` (Task 1).

## Architecture Decisions
1. **Auth.js-ийн оронд өөрийн session (spec-ийн өөрчлөлт — батлах шаардлагатай).**
   Auth.js v5-ийн Credentials provider нь database session дэмждэггүй (зөвхөн JWT). Харин spec нь
   "нууц үг сэргээсний дараа бусад session хүчингүй болно" гэж шаардана. Иймд энгийн DB session хэрэгжүүлнэ:
   санамсаргүй 32 байт токен → `httpOnly; Secure; SameSite=Lax` cookie, DB-д зөвхөн SHA-256 hash,
   30 хоногийн хугацаа. Нэг dependency-ээр цөөрч, бүх нэвтрэх арга нэг замаар явна.
2. **Rate limit Postgres хүснэгтэд** (fixed window, `key + windowStart`). Redis нэмэхгүй; олон instance дээр ч зөв ажиллана.
3. **Гадны үйлчилгээ интерфэйсийн ард:** `SmsSender`, `EmailSender` — dev/test-д console/in-memory fake.
4. **Шифрлэлт:** AES-256-GCM, `DATA_ENCRYPTION_KEY` (32 байт base64), хадгалах формат `v1:<iv>:<tag>:<ciphertext>` — хожмын rotation-д зориулж хувилбартай.
5. **Integration тест** жинхэнэ Postgres-ийн тусдаа `bakery_test` DB дээр, тест бүр transaction rollback.

## Dependency graph
```
scaffold ─→ lib primitives ─→ session + email auth ─┬→ guards + seed ─→ open bakery ─→ bakery profile ─→ approve CLI + payout API
                                                     ├→ password reset
                                                     └→ phone OTP
                                                                                     all ─→ E2E + coverage gate
```

## Task List
Дэлгэрэнгүй (acceptance, verify, files): [tasks/todo.md](todo.md)

### Phase 1: Foundation
- [x] T1: Төслийн суурь (Next.js, Prisma, Postgres, Vitest, Playwright, env)
- [x] T2: Нийтлэг primitives (Result, hash, encrypt, rate limit, SMS/email fake)

### Checkpoint A
### Phase 2: Нэвтрэлт
- [x] T3: Имэйлээр бүртгүүлэх / нэвтрэх / гарах (session)
- [x] T4: Эрхийн guard-ууд + admin seed
- [x] T5: Нууц үг сэргээх
- [x] T6: Утас + SMS OTP нэвтрэлт
- [x] T6b: OTP-ээр баталгаажсан бүртгэл + нууц үгээр нэвтрэлт (spec rev 4)

### Checkpoint B
### Phase 3: Бэйкер
- [x] T7: Бэйкер нээх (алхам 1, draft)
- [x] T8: Бэйкерийн профайл + данс (алхам 2, pending)
- [x] T9: `bakery:approve` CLI + `getBakeryPayoutAccount`
- [x] T10: E2E урсгал + coverage gate

### Checkpoint C: Complete

## Parallelization
T5 ба T6 нь T3/T4-ийн дараа бие биеэс хамааралгүй, гэхдээ хоёулаа `prisma/schema.prisma`-д migration нэмэх тул
дараалан хийнэ. Бусад бүх task дараалсан.

## Risks and Mitigations
| Risk | Impact | Mitigation |
|---|---|---|
| Өөрийн session бичих нь аюулгүй байдлын алдаа гаргах | High | Токен hash, cookie flag, session fixation (login бүрт шинэ токен), CSRF-д Server Actions-ийн origin шалгалт; T3-т тусгай тест |
| Монгол регистр / IBAN дүрэм буруу | Med | Validation-ийг жижиг функцэд тусгаарлаж, жинхэнэ жишээгээр unit тест; буруу бол засахад хялбар |
| Windows дээр argon2 native build | Low | `@node-rs/argon2` prebuilt binary-тэй; T2-т эхлээд шалгана |
| SMS үйлчилгээ үзүүлэгч сонгогдоогүй | Low | Интерфэйсийн ард; production-оос өмнө шийднэ |

## Open Questions
- ~~Architecture Decision 1~~ — батлагдсан 2026-11-18, SPEC-identity.md шинэчлэгдсэн.
