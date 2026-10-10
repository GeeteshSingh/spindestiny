# SpinDestiny — Test Report

> Actual test results are recorded here after each phase.
> Never record results that were not actually executed.

## Phase 0 — Bootstrap

Results were reported in the Phase 0 commit message (typecheck, lint, vitest, build, `GET /api/health`) but were not recorded here at the time. Re-verified during Phase 1: see below. Note that `npm run format:check`, which CI runs, was **failing on 16 files** at the Phase 0 commit; this was fixed in Phase 1.

## Phase 1 — Design system and routes

**Date:** 2026-10-10
**Environment:** Linux, Node 22, Chromium headless shell 156 (Playwright 1.64.0), production build (`next start`)

| Check                                             | Command                                             | Result                                                                                                                                     |
| ------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Type check                                        | `npm run typecheck`                                 | PASS (exit 0)                                                                                                                              |
| Lint                                              | `npm run lint`                                      | PASS (exit 0, no warnings)                                                                                                                 |
| Formatting                                        | `npm run format:check`                              | PASS                                                                                                                                       |
| Unit tests                                        | `npm run test:run`                                  | PASS, 19/19 (nav links map to page files, wheel ids unique, `cn`)                                                                          |
| Production build                                  | `npm run build`                                     | PASS, 20 static pages generated                                                                                                            |
| E2E suite                                         | `npm run build && npm run test:e2e`                 | PASS, 67/67                                                                                                                                |
| Routes: 200, one `h1`, >150 chars of main text    | `tests/e2e/routes.spec.ts`                          | PASS on all 16 page routes                                                                                                                 |
| No console errors (production)                    | `tests/e2e/routes.spec.ts`                          | PASS on all 16 page routes                                                                                                                 |
| No console errors or warnings (`next dev`)        | one-off Playwright script (not in the suite)        | PASS on all 16 page routes; dev server log clean                                                                                           |
| Unknown character id / unknown route              | `tests/e2e/routes.spec.ts`                          | PASS, HTTP 404                                                                                                                             |
| No cookies set                                    | `tests/e2e/routes.spec.ts`                          | PASS (backs the cookie-policy statement)                                                                                                   |
| All internal links resolve                        | `tests/e2e/routes.spec.ts`                          | PASS                                                                                                                                       |
| `noindex` on /admin, /account, /characters/demo   | `tests/e2e/routes.spec.ts`                          | PASS                                                                                                                                       |
| No horizontal overflow, 320/375/390/768/1024/1440 | `tests/e2e/responsive.spec.ts`                      | PASS on all routes at all widths                                                                                                           |
| Reflow at 200% text (640px viewport)              | `tests/e2e/responsive.spec.ts`                      | PASS (initially failed on `/` and `/spin`; fixed with rem-based grid columns)                                                              |
| axe-core (WCAG 2.0/2.1/2.2 A+AA + best practice)  | `tests/e2e/a11y.spec.ts`                            | PASS: zero serious/critical violations on 16 routes at 375px and 1280px (initially failed on `/characters/demo` for `dl` structure; fixed) |
| Keyboard: skip link, mobile menu, Escape          | `tests/e2e/interaction.spec.ts`                     | PASS                                                                                                                                       |
| Reduced motion disables wheel animation           | `tests/e2e/interaction.spec.ts`                     | PASS                                                                                                                                       |
| Lighthouse 12 (mobile, default throttling)        | `npx lighthouse@12` against `next start`            | `/`: Perf 92, A11y 100, BP 100, SEO 100. `/spin`: 89/100/100/100. `/leaderboards`: 97/100/100/100. `/how-it-works`: 97/100/100/100         |
| Database: compose up + Prisma connect             | `docker-compose up -d`, `npx prisma migrate status` | PASS with Compose v1.29.2; Prisma reached `localhost:5434` from a simulated fresh checkout                                                 |

### Not run in Phase 1

- Firefox and WebKit: only Chromium is installed and configured.
- Manual screen-reader testing (NVDA/VoiceOver): not performed.
- Real-device touch testing: not performed (viewport emulation only).
- Docker Compose v2 (`docker compose`): not installed on the dev machine; the file uses only syntax v2 supports, but it was not executed with v2.

### Known issues

- Lighthouse reports CLS 0.153 on `/` and `/spin`, attributed to the footer. Not reproducible with throttled Playwright emulation (zero layout-shift entries). Most likely the display font swap; the generated "Grenze Fallback" face fails to load on this machine. To be addressed in the performance phase.
- Running `next build` after `next dev --turbopack` in the same checkout failed once with `Invariant: no direct app page entry found for /_not-found`. A build from a fresh `.next` directory succeeded. If you see this, delete `.next` and rebuild.

### Final re-verification before the Phase 1 commit (2026-10-10)

Run from a fresh `.next`: `npm run lint` exit 0, `npm run typecheck` exit 0, `npm run format:check` exit 0, `npm run test:run` 19/19 pass, `npm run build` exit 0 (20 static pages), `npx playwright test` 67/67 pass. Lighthouse was not re-run; the scores above are from the earlier run on the same code.

## Phase 2 — Generation engine, schema and migration

**Date:** 2026-10-10
**Environment:** Linux, Node 22.23, Prisma 7.10.0, PostgreSQL 16 (project container `spindestiny-db`, throwaway `sd_test_*` databases), Chromium headless shell 156

| Check                              | Command                                        | Result                                                                                               |
| ---------------------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Formatting                         | `npm run format:check`                         | PASS                                                                                                 |
| Lint (incl. new `Math.random` ban) | `npm run lint`                                 | PASS, 0 warnings. Rule verified to reject a probe file using `Math.random`                           |
| Type check (app **and tests**)     | `npm run typecheck`                            | PASS. Now also type-checks `tests/` via `tsconfig.test.json` (previously excluded)                   |
| Unit tests                         | `npm run test:run`                             | PASS, 182/182 in 11 files (19 Phase 1 + 163 Phase 2); stable over 4 consecutive runs                 |
| Database tests                     | `TEST_DATABASE_URL=… npm run test:integration` | PASS, 26/26                                                                                          |
| Production build                   | `npm run build` (fresh `.next`)                | PASS, 20 static pages                                                                                |
| E2E (Phase 1 suite, unchanged)     | `npx playwright test`                          | 7 full runs: 5 × 67/67; 2 runs had 1 intermittent failure each in different tests (see known issues) |

Phase 2 unit coverage (from `TEST_STRATEGY.md`): 32 invalid-config cases rejected; every stat-band, trait-tier and alignment draw boundary; both ends of every band; 12 score/rarity boundary cases plus the worked example (338, Uncommon); rarity checked for all 675 possible scores; all 256 trait-bonus combinations; exact tier probabilities recomputed from the config by BigInt convolution (59.5464 / 21.7952 / 14.3156 / 3.5024 / 0.8405%), boundary-score probabilities, mean 295.02; chi-square (α = 0.001, fixed seeds, 200,000 draws) for alignment, bands, all 100 stat values, all four trait wheels and the three name lists; 100,000 seeded characters checked against every rule; draw order; reproducibility; `crypto.randomInt` used (spy) and `Math.random` never called; v1 rules hash locked (`562b54ee…3206`), unchanged by labels, changed by any scoring field; name lists exhaustively checked (55,296 names, longest 41 ≤ 42), duplicates, cross-list overlaps, format, blocklist; leaderboard comparator including "completedAt is ignored".

**Mutation check** (deliberately broken code, then restored and verified identical): moving one unit of band weight failed 8 tests; shifting the Rare threshold to 351 failed 6; an off-by-one in the band value range failed 9.

Database tests: migration applies on a fresh database; `prisma migrate diff --exit-code` reports no difference from migrations to schema and from the live database to schema (and was shown to fail when a column is added to the schema only); both partial indexes present with `(season, [alignment,] score DESC, "createdAt", id)` and `WHERE (("completedAt" IS NOT NULL) AND ("hiddenAt" IS NULL))`, `pg_index.indpred` set, and chosen by the planner for the leaderboard queries; every CHECK constraint rejects its violation with SQLSTATE 23514; all 675 scores accepted with their v1 rarity; one character per session (23505); 1,000 engine-generated characters accepted; SQL `ORDER BY score DESC, "createdAt" ASC, id ASC` equals the TypeScript comparator on 200 tied rows; unfinished and hidden characters excluded; generated Prisma client writes and reads a character. Throwaway databases dropped afterwards (verified).

### Not run in Phase 2

- The new CI jobs (typecheck with Prisma generate, `integration` with a Postgres service) were not executed on GitHub Actions; only the same commands locally.
- The migration was not applied to the local dev database `spindestiny` (left untouched; apply with `npx prisma migrate deploy --config prisma/config.ts`).
- Lighthouse was not re-run (no UI changes in Phase 2).

### Known issues

- **Intermittent Phase 1 e2e failures under full-suite load** (pre-existing tests; Phase 2 changed no app, component or e2e files). Seen twice in 7 runs, each time a different test: `/leaderboards/villains` main text read as 12 characters (the `loading.tsx` "Loading page" fallback text), and axe on `/` at 1280px. Neither reproduced in isolation (10/10 and 15/15). Likely causes: the e2e test reading the page before the loading fallback is replaced, and axe measuring contrast while the landing hero's fade-in animation is still running. Proposed fix (needs approval, outside Phase 2 scope): wait for finite animations to finish and for the loading fallback to disappear before asserting.

### Phase 2 correction: id ordering contract (2026-10-11)

ADR-020's claim that lowercase base36 ids sort identically in Postgres and JavaScript "regardless of database collation" was wrong. Verified counterexample on PostgreSQL 16: `da-x-icu` orders `a00000000000 ab0000000000 z00000000000 zz0000000000 aa0000000000`; `"C"` and JavaScript order `a00000000000 aa0000000000 ab0000000000 z00000000000 zz0000000000`. Fixed by declaring `"Character"."id"` `COLLATE "C"` in a new migration (ADR-021).

| Check                                                 | Command                                        | Result                                                                                                                  |
| ----------------------------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Database tests (now on a Danish-ICU-default database) | `TEST_DATABASE_URL=… npm run test:integration` | PASS, 32/32 (26 existing + 6 collation-contract tests)                                                                  |
| Mutation: collation migration removed                 | same                                           | 5 tests failed as expected (migration list, column collation, index collations, hostile-id ordering, keyset pagination) |
| Unit tests                                            | `npm run test:run`                             | PASS, 183/183 (adds code-unit vs locale comparator test)                                                                |

Final re-verification of this correction: `format:check`, `lint`, `typecheck` (app + tests) pass; unit 183/183; database 32/32; `npm run build` passes (20 pages). E2E not re-run: no app, component or e2e file changed. Throwaway `sd_test_*` databases confirmed dropped.

## Phase 3 — API, sessions, rate limiting, persistence

**Date:** 2026-10-11
**Environment:** Linux, Node 22.23, Prisma 7.10.0, PostgreSQL 16 (throwaway `sd_test_*` databases with a Danish ICU default collation), integration process time zone `Asia/Kolkata`, Chromium headless shell 156

| Check                        | Command                                                     | Result                                                                        |
| ---------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Formatting, lint, type check | `npm run format:check`, `npm run lint`, `npm run typecheck` | PASS (exit 0)                                                                 |
| Unit tests                   | `npm run test:run`                                          | PASS, 226/226 (43 new: config, crypto, rate limiter, request helpers, cursor) |
| Database/API tests           | `TEST_DATABASE_URL=… npm run test:integration`              | PASS, 78/78 (46 new API tests + 32 migration tests)                           |
| Production build             | `npm run build` (now runs `prisma generate` first)          | PASS; 6 dynamic API routes + 20 static pages                                  |
| E2E (Phase 1 suite)          | `npx playwright test`                                       | PASS, 67/67 (1 run)                                                           |
| HTTP smoke via `next start`  | curl against a throwaway migrated database                  | PASS (see below)                                                              |

API tests cover: cookie attributes (HttpOnly, SameSite=Lax, Path=/, 7-day expiry; Secure in production) and hash-only storage; no unrevealed values in any response; one millisecond-precise UTC timestamp for session and character (checked across a date boundary in Asia/Kolkata); resume; idempotent replay; 20 concurrent starts with one key → one session and character; missing/invalid key and client-supplied fields → 400 with nothing created; cross-site → 403; rate limits (429 + Retry-After, window reset, hourly limit, resumes/replays free, per-IP and per-session independence, no raw IP stored); reveals (only that wheel, repeatable, trait details, invalid wheels/extra fields → 400 with no change, 404 without session, auto-complete on last wheel); complete (reveals remaining, preserves reveal order, 20 concurrent completes → one `completedAt`, body fields rejected, new character after completion); expiry boundary (resumable at expiresAt − 1 ms, 410 at expiresAt, status EXPIRED); retention cleanup (nothing deleted at 30 days − 1 ms after expiry, unfinished sessions deleted at 30 days, completed and open sessions untouched); public characters (404 for unfinished, hidden, malformed, unknown; no private fields); leaderboards (multi-page order equals the comparator, consecutive ranks, hero/villain filters, public fields only, invalid board/cursor/limit/extra parameter → 400, Prisma's actual page queries use the partial indexes per `EXPLAIN`).

**Mutation checks** (deliberate bug, then restored and verified identical): expiry off-by-one → 1 failure; leaking unrevealed results → 2; rate-limit hits not recorded → 5; keyset including the cursor row → 2; removing the row lock → initially **not caught**. The concurrency test advanced a shared clock before the requests ran, so double completions wrote identical timestamps. Fixed the test (clock advances on every read); the no-lock mutation now fails 3/3 runs and the real code passes 3/3.

**HTTP smoke** (`next start`, production mode): without `APP_HMAC_SECRET` every API route fails closed with 500 and logs `api_config_error` (pages unaffected). With a secret: start 201 with `Secure; HttpOnly; SameSite=lax; Path=/` cookie expiring in 7 days; replay 200; no key 400; cross-site 403; `{"score":680}` 400; resume shows 0 revealed and no character; reveal 200; complete 200; character 200; unknown character 404; leaderboard 200; bad board 400; pages set no cookies; no server errors.

### Not run in Phase 3

- Upstash store against a real Upstash database (unit-tested with a mocked REST API only; no credentials).
- New CI behaviour on GitHub Actions (only the same commands locally).
- Load or performance testing of the API and deep leaderboard pages.
- E2E repeated only once this phase; the intermittent Phase 1 flake documented above was not seen.

### Phase 3 correction: atomic rate-limit admission (2026-10-11)

**Problem (reported in review):** `checkLimits()` and `recordHit()` were separate, so concurrent requests could all pass the check before any hit was recorded. Reproduced before the fix: 10 simultaneous new-session requests from one IP with a limit of 2 created 10 sessions; 10 simultaneous reveals with a limit of 2 all succeeded.

**Fix:** a single atomic `admit` operation. Upstash: one Lua `EVAL` that checks every window (membership, then capacity) and adds the member to all windows only if none refuses. In memory: synchronous check-and-record within the process. Approved limits, distinct-member counting, fixed-window semantics and `Retry-After` are unchanged.

| Check                                                          | Result                                                                                                                                                                                                                                                                                                                                 |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit (rate limiter)                                            | 13 tests: window semantics, denied attempts not recorded, already-counted members free, 50 simultaneous distinct → exactly 3, Upstash request shape and error handling                                                                                                                                                                 |
| Real Redis (`rate-limit-redis.test.ts`)                        | 5 tests: the production Upstash store's script on Redis 7 via a REST-to-RESP shim: 50 simultaneous distinct → exactly 3; same member ×20 → counted once; two windows → nothing recorded when one is full; Retry-After; **control:** a naive check-then-add over the same harness admitted more than 3 (proves the harness interleaves) |
| API (`sessions-api.test.ts`)                                   | 10 simultaneous new sessions from one IP (limit 2) → exactly 2 created, 8 × 429 with Retry-After 60; 10 simultaneous reveals (limit 2) → exactly 2                                                                                                                                                                                     |
| Mutation: `await` between check and record in the memory store | 2 unit + 2 API tests failed                                                                                                                                                                                                                                                                                                            |
| Mutation: separate capacity check before the Upstash script    | 2 real-Redis tests failed                                                                                                                                                                                                                                                                                                              |

Remaining limitations: the script was verified on Redis 7, not on a real Upstash database (no credentials); memory limits are per server instance; fixed windows allow up to 2× a limit across a window boundary; a new session's slot is reserved at admission even if creation then fails; store errors still fail open.

Final verification of this correction (fresh `.next`): `format:check`, `lint`, `typecheck` exit 0; unit 231/231 (16 files); integration 85/85 (3 files: migration 32, API 48, real-Redis 5); `npm run build` passes; E2E 67/67. No `sd_test_*` databases or `rl:*` Redis keys left afterwards. CI's integration job now also starts a `redis:7-alpine` service (not yet run on GitHub Actions).
