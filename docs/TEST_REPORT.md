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

## Phase 4 — Wheel UI, animations, sharing

**Date:** 2026-10-11
**Environment:** Linux, Node 22.23, Next.js 15.5.27 production build, PostgreSQL 16 (disposable `sd_test_*` / `sd_test_e2e_*` databases), Redis 7 (test-only container), Chromium headless shell 156

| Check                        | Command                                                         | Result                                                                                                                                                                                                                                                                                                   |
| ---------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Whitespace                   | `git diff --check`                                              | PASS                                                                                                                                                                                                                                                                                                     |
| Formatting, lint, type check | `npm run format:check`, `lint`, `typecheck`                     | PASS (exit 0, 0 lint warnings; typecheck covers app and tests)                                                                                                                                                                                                                                           |
| Unit + component tests       | `npm run test:run`                                              | PASS, 315/315 in 24 files (84 new: API client, reducer, reel, share, card mapping, components, hook)                                                                                                                                                                                                     |
| Database/API/Redis tests     | `TEST_DATABASE_URL=… TEST_REDIS_URL=… npm run test:integration` | PASS, 85/85 (unchanged from Phase 3)                                                                                                                                                                                                                                                                     |
| Production build             | `npm run build`                                                 | PASS; `/spin` now dynamic (reads cookie presence), 12.2 kB route JS                                                                                                                                                                                                                                      |
| Browser suite (incl. axe)    | `TEST_DATABASE_URL=… npm run test:e2e`                          | PASS, 85/85 on three consecutive runs (18 new game-flow tests)                                                                                                                                                                                                                                           |
| Previously flaky route tests | `npm run test:e2e -- tests/e2e/routes.spec.ts --repeat-each=20` | PASS, 420/420                                                                                                                                                                                                                                                                                            |
| Dependency audit             | `npm audit`                                                     | 11 issues (1 moderate, 10 high), **identical to the Phase 3 lockfile**; none from the new dev dependencies. All in Next.js/PostCSS, the Prisma CLI and eslint-config-next; npm's only fixes are major-version changes (Next 16, Prisma 6, eslint-config-next 14). Deferred to the Phase 8 security pass. |
| Client bundle check          | grep of `.next/static` after build                              | No Prisma, Zod rules, `tokenHash`, `hmacSecret` or option data in client chunks                                                                                                                                                                                                                          |

Browser coverage (`tests/e2e/spin.spec.ts`, real API and database): one session per double click and resume after refresh (with the same committed values); a start response lost after commit is retried with the same Idempotency-Key and replays the session (exactly one row for the key); the key never appears in URLs or storage and the cookie is unreadable by scripts; nothing is shown while a reveal is held, the reel appears only after the response and its final frame equals the server value, which matches the database; one reveal request per double click; out-of-order responses keep their own committed values; a reveal response lost after commit is retried and shows the committed value; a failed reveal shows an error and retry, never a value; unrevealed name and traits are absent from the page; reduced motion starts no keyframe animation and never mounts the reel while still announcing results; the full flow by keyboard only, with focus on the character name at completion, card values equal to the database and unchanged after refresh, and no console errors; the card appears only when the server reports completion (checked against the database after 10 and 11 wheels); native share with the canonical URL, dismissed share sheet with no error, clipboard fallback, manual-copy fallback; no horizontal overflow at 320–1440 px mid-session and completed; axe (WCAG 2.0–2.2 A/AA + best practice) with no serious or critical violations mid-session and completed.

**Mutation checks** (deliberate bug, then restored and verified identical): showing the result while spinning → 2 component tests failed; ignoring reduced motion → 6 component tests and the reduced-motion browser test failed; generating a new key per start attempt → 1 failed; removing the in-flight de-duplication → **initially not caught** (React flushes state after each click, so the status guard already blocked click-driven duplicates). Added hook tests that call `reveal()`/`start()` twice in the same tick; without the guard they now fail.

**Issues found and fixed during Phase 4:**

- First visit logged a console error: `GET /api/sessions/current` returns 404 when there is no session, and Chrome logs 4xx fetches. The page now checks only for the cookie's presence and skips the lookup when there is none (API unchanged).
- Root cause of the intermittent Phase 1 e2e failure: the root `loading.tsx` wrapped every page in a Suspense boundary, so prerendered pages contained the "Loading page" fallback with the real content hidden until a batched reveal script ran — a brief visible flash on every page. Removed the root `loading.tsx`; prerendered HTML now contains the content directly. Loading states for data-fetching routes are a Phase 5 gate item.
- Two e2e tests corrected for harness behaviour, not weakened: Playwright's `route.fetch()` applies the "lost" response's cookie, so the lost-start test now clears it (otherwise the server correctly _resumed_); the reduced-motion test counted colour transitions on buttons, so it now asserts that no keyframe animation starts at any point and nothing moves or rotates.
- Robustness: the API client can no longer reject on unexpected errors; a missing `crypto.randomUUID` reports a clear error; a malformed character id hides sharing instead of crashing.
- The Phase 1 test "spin controls are disabled and explain why" checked for the "Spinning isn't open yet" notice, which no longer exists. Replaced by a stronger test: wheels are disabled before a session and enabled after starting one.

### Not verified in Phase 4

- **Shared links open a page:** `/characters/{id}` is Phase 5 scope and currently returns 404 for real characters. Share uses the canonical URL; the page itself is a Phase 5 gate item.
- Real screen-reader testing (NVDA/VoiceOver), real touch devices, Firefox/WebKit.
- CI jobs on GitHub Actions (same commands run locally only).
- Upstash itself (unchanged from Phase 3: verified on Redis 7 only).

## Phase 5 — Public character pages and leaderboards

**Date:** 2026-10-10. Environment: Node 22.23.1, PostgreSQL 16 (`spindestiny-db`, disposable `sd_test_*` / `sd_test_e2e_*` databases only), Redis 7 test container, Playwright Chromium 156 and Firefox 157.

| Check                        | Command                                                                                             | Result                                                                                                                                                                                    |
| ---------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Whitespace                   | `git diff --check`                                                                                  | PASS                                                                                                                                                                                      |
| Formatting, lint, type check | `npm run format:check`, `lint`, `typecheck`                                                         | PASS (exit 0, 0 lint warnings)                                                                                                                                                            |
| Unit + component tests       | `npm run test:run`                                                                                  | PASS, 365/365 in 29 files (50 new: leaderboard list/body/tabs, character page/layout/metadata, featured, origin, date/article helpers)                                                    |
| Database/API/Redis tests     | `TEST_DATABASE_URL=… TEST_REDIS_URL=… npm run test:integration`                                     | PASS, 105/105 in 4 files (20 new in `public-pages.test.ts`)                                                                                                                               |
| Production build             | `npm run build`                                                                                     | PASS; `/`, `/characters/[id]`, its OG image and the three boards are dynamic (no data at build time)                                                                                      |
| Browser suite, Chromium      | `TEST_DATABASE_URL=… npm run test:e2e`                                                              | PASS, 98/98 on three consecutive runs (16 new in `public.spec.ts`; 3 route tests for the removed `/characters/demo` sample dropped)                                                       |
| Browser suite, Firefox       | `E2E_FIREFOX=1 TEST_DATABASE_URL=… npm run test:e2e -- --project=firefox --workers=2`               | PASS, 98/98 on three consecutive runs (2 workers; see below for 4 workers)                                                                                                                |
| Index use at scale           | `EXPLAIN (ANALYZE, BUFFERS)` on 50,000 rows (disposable DB)                                         | First pages: index-only scans on `character_board_all`/`_side`, ≈0.05 ms. Cursor at row 25,000: same index, ≈11 ms. Rank counts: ≈13 ms (seq scan chosen) / ≈6 ms (bitmap on the indexes) |
| Dev-mode hydration           | `next dev` from an isolated copy, Chromium + Firefox, 8 pages incl. cursor pages, client navigation | 0 hydration messages; one Next.js dev warning about `scroll-behavior: smooth`, fixed with `data-scroll-behavior="smooth"`                                                                 |
| Dependency audit             | `npm audit`                                                                                         | 11 (1 moderate, 10 high), identical to the Phase 4 baseline; no dependency changes in Phase 5                                                                                             |

Coverage highlights: the full journey (start, reveal all 11 wheels one by one, completed card, clipboard share, open the shared URL in a fresh cookie-less context, same name/rarity/score, follow the side-board rank link, find the row on the correct board and page, its rank equal to the API's authoritative position, absent from the other side's board, open it from the leaderboard; no console errors); metadata (title, description, canonical, `og:url`, `twitter:card`, OG image 200 `image/png`); 404 for unknown, malformed (`ZZZ…`, 11 chars, `' OR 1=1`), the former `demo` sample and a real **unfinished** character's id on the page, the API and the OG image, with no internals in the HTML; page source free of `sessionId`, `tokenHash`, `idempotencyKey`, `rulesHash`, `hiddenAt`; pagination over ≥30 characters (≤25 rows per page, consecutive ranks within a page, increasing across pages, no duplicate ids, concatenation in `score DESC, createdAt ASC, id ASC`, end-of-list message, "Back to the top"); hero/villain boards list only their side; invalid cursors show a recovery link; board tabs by keyboard with `aria-current`; home featured equals the API top 3 and links to the character page; no horizontal overflow and no serious/critical axe issues for the character page and two boards at 320–1440 px. Integration: tie-break by byte-order id on equal score and `createdAt` (Danish ICU default collation), rank = position for every row of every board, ranks equal listing ranks, null rank for unfinished/hidden/other-season/opposite-side, index use for rank counts, empty boards, exact last page, a cursor row hidden between requests (no duplicates or skips).

**Mutation checks** (deliberate bug, then restored): rank count without the id tie-break → 3 integration tests failed; public lookup ignoring `completedAt` → 1 failed; leaderboard ignoring the cursor → 1 unit test failed; generic metadata title → 1 failed; visibility check moved from the layout into the page (under `loading.tsx`) → both e2e 404 tests failed (unknown ids answered **200**, a soft 404).

**Issues found and fixed during Phase 5:**

- **Soft 404 (found before implementation):** a `notFound()` in a page under `loading.tsx` is sent with HTTP 200 (verified on a production build). The visibility check runs in the segment layout instead.
- **Firefox dropped "Next page" clicks** with a route-level `leaderboards/loading.tsx`: 4 of 40 first clicks lost shortly after load (twice the page stayed stuck after a second click); 0 of 40 without a loading state; 0 of 50 with a cursor-keyed `<Suspense>` boundary, which now provides the leaderboard loading state (ADR-025). Chromium and all other link types were unaffected.
- **Grammar in share text and descriptions:** "a uncommon villain" (Phase 4 share text had the same bug). Fixed with a tested article helper in both places.
- Test-harness fixes (not weakened): wait for streamed content to replace the loading fallback before reading it; wait for the exact next-page URL (from page 2 on the URL already contains a cursor); clipboard permissions are granted only in Chromium (Firefox has none to grant).

### Not verified in Phase 5

- **WebKit/Safari:** blocked; Playwright WebKit needs the system library `libavif16` (`sudo apt-get install libavif16`), not installed without approval.
- **Firefox with 4 workers:** on this machine (8 cores, ~1–3 GB free memory) Firefox runs with the default 4 workers time out in the multi-route tests (each page's axe scan or the 15-route loops take 3–6× longer under contention; idle, a Firefox axe scan takes 0.7–1.5 s). The same specs pass with 2 workers. The Phase 4 suite passed in Firefox with 4 workers; the extra load is Phase 5's heavier tests.
- Real screen readers, real touch devices, GitHub Actions CI (Firefox is opt-in and not in CI), Upstash, social-network preview rendering (only the tags and image response were checked).
