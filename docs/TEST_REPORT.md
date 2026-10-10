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

## Phase 4 Amendment A — Automated roulette, Antihero, rules v2

Full phase report: `docs/phase-reports/PHASE_04A_AUTOMATED_ROULETTE.md`.

**Date:** 2026-10-10. Approved with Option A (rules v2 in season 1). **Browser testing was not run**, per the owner's instruction; Geetesh will test manually.

| Check                        | Command                                                         | Result                                                                                                                               |
| ---------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Whitespace                   | `git diff --check`                                              | PASS                                                                                                                                 |
| Formatting, lint, type check | `npm run format:check`, `lint`, `typecheck`                     | PASS (exit 0, 0 lint warnings)                                                                                                       |
| Unit + component tests       | `npm run test:run`                                              | PASS, 405/405 in 32 files, on three consecutive full runs                                                                            |
| Database/API/Redis tests     | `TEST_DATABASE_URL=… TEST_REDIS_URL=… npm run test:integration` | PASS, 122/122 in 5 files (17 new in `roulette.test.ts`; migration list and public-field list updated)                                |
| Production build             | `npm run build`                                                 | PASS; new route `/api/sessions/current/antihero-path`; `/spin` 19.2 kB route JS                                                      |
| Client bundle check          | grep of `.next/static`                                          | No `PrismaClient`, `tokenHash`, `hmacSecret`, `rulesHash`, rules hash or `DATABASE_URL`                                              |
| Browser e2e (Playwright)     | not run                                                         | **NOT RUN** (owner instruction). `spin.spec.ts` rewritten for the one-click flow; `public.spec.ts` and `interaction.spec.ts` adapted |

New tests:

- **Rules:** v2 is v1 plus the alignment change (fingerprint and labels compared); v1 hash still locked; exact draw boundaries 0/3999/4000/7999/8000/9999; chi-square 40/40/20 on 200,000 draws; same seed gives identical stats, traits, name and score in v1 and v2; registry resolves v1 and v2; schema requires hero and villain.
- **Integration (real Postgres):**
  - v2 sessions stamped with v2 and its hash in season 1
  - out-of-order reveals return 409 and change nothing; skip reveals in order
  - an Antihero waits for the choice: open, not public, not on any board
  - the choice is recorded once: the same path is idempotent, a different path returns 409; 20 concurrent mixed choices record exactly one
  - choice unavailable before all wheels, or for heroes and villains
  - input, origin and session validation; an expired Antihero can't choose
  - an unfinished v1 session finishes under v1 (any order, Hero or Villain, v1 hash)
  - Antiheroes only on all-characters; public API shows the path
  - CHECK constraints reject a path on a non-Antihero and a completed Antihero without a path
- **Client:**
  - every stat value 1–100 for every stat, every trait option, every alignment has a reaction; fallbacks, no repeats, deterministic
  - audio: decelerating tick times; casino and cinematic scheduling; silent when muted; no sound before unlock; never throws when audio is missing, blocked or broken
  - reducer: reveal order equals the server's; sequence, dwell, pause, failure pause and choice states
  - component (jsdom):
    - one click reveals all 11 in order with reactions and then the card
    - a double click gives one session
    - nothing is shown before the server answers
    - each reel ends on the server value; sounds play, with a distinct final spin
    - reduced motion mounts no reel
    - works with no audio; mute and style controls
    - Pause and Continue; Skip uses `complete` once; a failed reveal pauses and Continue retries it
    - resume needs Continue
    - Antihero choice: recorded once, path shown on the card, still pending after a refresh

**Mutation checks** (deliberate bug, then restored):

| Mutation                                                    | Tests failed  |
| ----------------------------------------------------------- | ------------- |
| No server order rule                                        | 1 integration |
| Antihero completes without a choice                         | 7 integration |
| Choice not locked                                           | 2 integration |
| v1 sessions read with v2 rules                              | 1 integration |
| Client reveals in the old canonical order (alignment first) | 6 component   |
| Auto-run on resume                                          | 1 component   |
| No double-submit guard on the choice                        | 1 component   |
| No dwell                                                    | 2 reducer     |

**Test-harness fixes (not weakened):**

- Component tests read the live region with `waitFor`, and keep a button reference whose label changes after the first click.
- The component tests that run whole sequences on real timers have an explicit 20 s budget. The first full-suite run timed out at the old 3 s wait under parallel load; with the budget, the suite passed three runs in a row.

### Not verified in Phase 4 Amendment A

- **Everything in a real browser** (owner instruction):
  - how the animation and both sound styles look and sound
  - keyboard and screen-reader behaviour, reduced motion
  - the rendered OG image for an Antihero
  - the updated Playwright specs
- **Local dev database:** the two new migrations still have to be applied to it (`npx prisma migrate deploy --config prisma/config.ts`). They ran only on disposable test databases.
- **Copy follow-up:** the How it works page still says the odds "will be published here when the generator goes live" (Phase 1 copy, out of scope).

### Amendment A refinement: sound levels and spin pacing (2026-10-10)

From Geetesh's manual testing: the sound was too quiet and the spins too fast. Gameplay, rules, APIs and the schema are unchanged.

| Check                                       | Result                                                                                |
| ------------------------------------------- | ------------------------------------------------------------------------------------- |
| `git diff --check`, format, lint, typecheck | PASS (0 lint warnings)                                                                |
| Unit + component tests                      | PASS, 414/414, on five consecutive full runs                                          |
| Production build                            | PASS, built from an isolated copy so the running dev server's `.next` was not touched |
| Integration tests                           | Not re-run: no server, database or API code changed                                   |
| Browser / Playwright                        | **Not run** (owner instruction)                                                       |

New and updated tests:

- **Audio:**
  - voices route through the master bus and limiter
  - the final reveal peaks louder than a tick, and no voice peaks above 1
  - mute sets the master to 0 and stops scheduled voices; `stopAll` stops them
  - the easing has a gentle start and a long, slow finish
- **Components:**
  - spin shapes are 2.6 s and 5 s
  - Skip mid-spin finishes at once and stops sound
  - the final reel holds for the beat before the reveal
  - leaving the page stops sound

**Mutation checks** (each caught by 1 test): removing the final beat; Skip without stopping sound; mute without stopping scheduled voices.

**Harness fix:** in two component tests, the reel's `animationend` was dispatched before its listener effect had run, which made them flaky under parallel load (2 of 4 runs failed). The tests now flush effects first.

## Phase 6 — Admin, moderation and audit log

**Date:** 2026-10-10. Report: `docs/phase-reports/PHASE_06_ADMIN.md`. Browser testing not run (owner instruction).

| Check                                           | Command                                                         | Result                                                                                                                                                                                      |
| ----------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint, format                                    | `npm run lint`, `format:check`                                  | PASS (0 warnings)                                                                                                                                                                           |
| Type check                                      | `tsc --noEmit` (app and tests)                                  | PASS. In the working tree, `.next/types` held a stale reference to the moved `src/app/admin/page.tsx` (generated output; regenerates on build or dev); a fresh copy type-checks with exit 0 |
| Unit tests                                      | `npm run test:run`                                              | PASS, 423/423 (9 new: scrypt hashing)                                                                                                                                                       |
| Integration                                     | `TEST_DATABASE_URL=… TEST_REDIS_URL=… npm run test:integration` | PASS, 138/138 (16 new in `admin.test.ts`; migration list updated)                                                                                                                           |
| Production build                                | `next build` (isolated copy)                                    | PASS; admin routes dynamic; middleware 34.1 kB                                                                                                                                              |
| HTTP check (curl, production build, no browser) | `curl` against `next start`                                     | `/admin*` → 307 `/admin/login`; `/admin/login` 200 `noindex, nofollow`; admin API without a session → 401                                                                                   |
| Playwright `tests/e2e/admin.spec.ts`            | not run                                                         | **NOT RUN** (owner instruction)                                                                                                                                                             |

## Phase 7 — Privacy, consent, legal pages, contact form, UPI

**Date:** 2026-10-10. Report: `docs/phase-reports/PHASE_07_PRIVACY_LEGAL_UPI.md`. Browser testing not run.

| Check                                                       | Result                                                                                                                                                                |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `git diff --check`, format, lint, typecheck (app and tests) | PASS (0 problems)                                                                                                                                                     |
| Unit tests                                                  | PASS, 480/480 (56 in `tests/unit/legal/`)                                                                                                                             |
| Integration                                                 | PASS, 144/144 (6 new in `forms.test.ts`; migration list updated)                                                                                                      |
| Production build (isolated copy, UPI unset)                 | PASS                                                                                                                                                                  |
| HTTP checks of the production build                         | All 8 legal pages 200 with content and missing-detail markers; `/spin` has no support section; no external scripts or consent banner on `/`; browsing sets no cookies |
| `npm audit` after adding `nodemailer`                       | 11 (1 moderate, 10 high), unchanged                                                                                                                                   |
| Browser / Playwright                                        | NOT RUN                                                                                                                                                               |

**Found and fixed:** React 19 keeps `async` scripts in `<head>` after unmount, and an executed third-party script can't be unloaded. Withdrawing a granted category now reloads the page (`saveConsent`), with a unit test.

## Phase 8 — Security, accessibility, performance

**Date:** 2026-10-10. Report: `docs/phase-reports/PHASE_08_SECURITY_ACCESSIBILITY_PERFORMANCE.md`.

| Check                                              | Result                                                                                                              |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Format, lint, typecheck (app and tests)            | PASS (0 problems)                                                                                                   |
| Unit tests                                         | PASS, 505/505 in 39 files (9 security/logging, 16 axe-in-jsdom)                                                     |
| Integration                                        | PASS, 144/144 (also confirms the Prisma CLI works with the `deepmerge-ts` 8 / `mysql2` overrides)                   |
| Production build (isolated copy)                   | PASS; first-load JS shared 103 kB; `/spin` 128 kB, `/characters/[id]` 111 kB, `/leaderboards` 108 kB                |
| HTTP header check (`next start`)                   | CSP and all headers present; a local http build sends no HSTS, no `upgrade-insecure-requests` and no `X-Powered-By` |
| `npm audit --omit=dev`                             | **0 vulnerabilities**                                                                                               |
| `npm audit` (all)                                  | 5 high, dev-only ESLint chain (`braces` ≤ 3.0.3, no patched release); was 11 (1 moderate, 10 high)                  |
| Lighthouse                                         | **NOT RUN** (needs a browser)                                                                                       |
| Real-browser axe / screen reader / contrast / zoom | **NOT RUN**                                                                                                         |

**Found and fixed:**

- HSTS and `upgrade-insecure-requests` were sent by any production build, including `http://localhost`, which could pin HSTS to localhost and break local testing. They're now sent only for an HTTPS site URL.
- `X-Powered-By` was removed.

## Phase 9 — Advertising adapter

**Date:** 2026-10-10. Report: `docs/phase-reports/PHASE_09_ADVERTISING.md`.

| Check                                                     | Result                                                                                                 |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Ad adapter unit tests (`tests/unit/ads/ad-slot.test.tsx`) | PASS, 11 (config validation, consent gating, label and reserved space, timeout collapse without retry) |
| Game completes with ads disabled (component)              | PASS (no ad slot, no `script[src]`)                                                                    |
| Real ad network                                           | NOT RUN: none approved or configured                                                                   |

## Phase 10 — Full suite and production build (2026-10-10)

Report: `docs/phase-reports/PHASE_10_TESTS_AND_BUILD.md`. Everything below was actually run on 2026-10-10, except where marked NOT RUN.

| Command                                                           | Result                                                                                                                                                                                                                                                   |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `git diff --check`, `npm run format:check`                        | PASS                                                                                                                                                                                                                                                     |
| `npm run lint`                                                    | PASS, 0 problems                                                                                                                                                                                                                                         |
| `tsc --noEmit` (app) and `tsc -p tsconfig.test.json` (fresh copy) | PASS, exit 0                                                                                                                                                                                                                                             |
| `npx vitest run`                                                  | PASS, **518/518** in 40 files                                                                                                                                                                                                                            |
| `TEST_DATABASE_URL=… TEST_REDIS_URL=… npm run test:integration`   | PASS, **144/144** in 7 files                                                                                                                                                                                                                             |
| `next build` (isolated copy)                                      | PASS                                                                                                                                                                                                                                                     |
| HTTP smoke test of `next start` on a throwaway migrated database  | 16 page routes 200; `/admin` 307; v2 start → 11 ordered reveals → Antihero pending → choice → completed; character page 200, OG image 200 `image/png`, API 200; on the leaderboard and home featured; 0 external scripts; no `Set-Cookie` while browsing |
| Admin seed on a throwaway database                                | creates a lower-case email and scrypt hash; refuses the placeholder                                                                                                                                                                                      |
| `npm audit --omit=dev` / `npm audit`                              | 0 / 5 high (dev-only ESLint chain, no fix)                                                                                                                                                                                                               |
| Playwright (`npm run test:e2e`)                                   | **NOT RUN** (owner restriction)                                                                                                                                                                                                                          |
| Lighthouse, real-device and real-browser accessibility checks     | **NOT RUN**                                                                                                                                                                                                                                              |

**Measured performance (build output):**

- First-load JS shared: 103 kB. Largest route: `/spin` at 132 kB; others 103–111 kB. Middleware: 34.4 kB.
- Fonts: self-hosted via `next/font` with `display: swap`.
- Images: none are raster except the OG image, which is generated on demand.
- Database: the leaderboard and rank figures from Phase 5 (50,000 rows) still apply; no query changes since.
- Not measured (needs a browser): layout shift, animation frame rate on mobile.

## Phase 11 — Deployment and launch readiness (2026-10-10)

Report: `docs/phase-reports/PHASE_11_DEPLOYMENT_LAUNCH.md`.

| Check                                                    | Result                                                                                                                                                                                                                                                                  |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fresh copy: `npm ci`                                     | PASS (23 s). npm 12 blocked 2 dependency install scripts (`esbuild` self-check, `unrs-resolver`); `tsx` still works. **Found:** the Prisma client wasn't generated, so `npm run dev` would fail. **Fixed** with a root `postinstall: prisma generate`, then re-verified |
| Fresh copy: migrate → seed → `npm run dev`               | PASS on a throwaway DB; `/api/health` ok; `/`, `/spin`, `/leaderboards`, `/privacy-policy`, `/admin/login` 200; v2 session created                                                                                                                                      |
| Cron cleanup endpoint (`tests/integration/cron.test.ts`) | PASS, 7 (bad or missing tokens 401; no secret means always 401; retention applied; completed sessions untouched)                                                                                                                                                        |
| Integration total                                        | 151/151 (8 files)                                                                                                                                                                                                                                                       |
| Unit total                                               | 518/518                                                                                                                                                                                                                                                                 |
| Lint, types, format                                      | PASS                                                                                                                                                                                                                                                                    |
| Real deployment, domain, HTTPS, Vercel Cron              | NOT RUN (no authorisation or credentials)                                                                                                                                                                                                                               |

## Phase 12 — Spin events, reactions and reel rendering (2026-10-10)

Report: `docs/phase-reports/PHASE_12_REEL_GENERATION.md`.

| Check                                               | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/unit/reels/events.test.ts`                   | PASS, 51 (replay of 40 seeds and every alignment/path; v1 any-order; interleaved render events ignored; fails closed on gaps, missing start, out-of-order v2, tampered stat/tier/alignment, completion mismatch, incomplete log, duplicate reveal, wrong rules hash, missing Antihero path)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `tests/unit/reels/reactions.test.ts`                | PASS, 13 (catalogue integrity and categories; triggers; priority order; determinism; no repeats within a reel; cooldown across reels; optional provider: off by default, accepted, timeout, error and invalid output fall back)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `tests/unit/reels/script.test.ts`                   | PASS, 9 (script equals the stored facts for 30 seeds; recorded order; strips land on the result; Antihero path only for Antiheroes; both paces within platform limits and under 60 s; contiguous scenes; sound cues)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `tests/unit/reels/reel-frame.test.tsx`              | PASS, 9 (hook without spoilers; spin then landing with the reaction; build-up panel; Antihero choice; full card; verdict; closing; deterministic markup; easing monotonic)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `tests/unit/reels/storage.test.ts`                  | PASS, 3 (local put/delete; path traversal refused; Blob only with a token)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `tests/integration/reels.test.ts`                   | PASS, 19. Covers: events through the real API, with replay matching the DB row for normal, skip and Antihero runs; no duplicates under concurrent and repeated reveals; the immutability trigger; cascade delete; idempotent requests including 5 concurrent; legacy and forged logs refused; admin auth and origin checks; the worker success path with an admin-only video route and Range; out-of-limit videos not eligible; backoff, attempt limit and audited retry; lease takeover with a fenced stale completion; concurrent workers; cancel mid-render deleting the file; the game unaffected by a broken renderer; hide → cancel and ineligible → file deleted; 30-day retention; storage errors keeping rows; the cron including reels; requeue after expiry; DB CHECK constraints |
| Unit total                                          | **603/603** (45 files)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Integration total                                   | **170/170** (9 files)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Lint, types (app + tests), format                   | PASS (the only `tsc` message is the stale `.next/types` reference to the moved admin page; fresh copies are clean)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Remotion bundle (`@remotion/bundler`, webpack only) | PASS: composition and three sound files bundled with the `@/` alias                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `next build` (isolated copy)                        | PASS; the website's function traces contain no Remotion packages                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Migration on throwaway DBs + drift check            | PASS. **Found and fixed:** `offsetMs` overflowed `INTEGER` for render events more than 24.8 days after the session; now `BIGINT` (the migration was never applied outside throwaway DBs)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `npm audit --omit=dev` / `npm audit`                | 0 / 5 high (unchanged dev-only chain)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Rendering an MP4 (`npm run reel:worker`)            | **NOT RUN:** needs headless Chrome (owner's browser restriction)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Blob upload                                         | **NOT RUN:** no `BLOB_READ_WRITE_TOKEN`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

## Phase 13 — Reel selection and Instagram publishing (2026-10-10)

Report: `docs/phase-reports/PHASE_13_PUBLISHING.md`. All Instagram behaviour is tested against mocks; **no real Meta API call was made** (no credentials).

| Check                                            | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/unit/publishing/instagram-client.test.ts` | PASS, 20. Covers: config validation (publishing off unless exactly `true`; bad API version ignored); 14 error-code classifications from Meta's table; request shapes for container, status, publish and permalink against a mocked `fetch`; the token only in the `Authorization` header and never in URLs or errors; timeouts transient; unsafe permalinks dropped                                                                                                                                                                                                                                                                       |
| `tests/unit/publishing/selection.test.ts`        | PASS, 5 (scoring with reasons, maximum 95; deterministic over 50 characters; similarity signature; caption facts, site and limits with no visitor data; state machine transitions)                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `tests/integration/publishing.test.ts`           | PASS, 18. Covers: safe defaults; the full approval flow with one container and one publish, never while processing; reject never re-proposed; every acceptance criterion (render failure, duplicates under concurrency plus the partial unique index, invalid credentials pause, processing timeout and retry, lost publish response, container/media/rate-limit handling, the auto-publish gate, manual mode offline); the rolling daily limit; the threshold and bounded queue; auto-render off by default; hiding cancels before publishing; retention keeps queued videos; admin API auth, origin, validation and refusals; cron auth |
| Unit total                                       | **628/628** (47 files)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Integration total                                | **188/188** (10 files)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Migration on throwaway DBs + drift check         | PASS. **Found and fixed:** the partial unique index predicate had to be written in Postgres's normalised form (`= ANY (ARRAY[…])`) to avoid permanent drift                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Lint, types, format                              | PASS (stale `.next/types` message only)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Real Instagram publication                       | **BLOCKED:** no Meta app, professional account or token                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

## Phase 14 — Admin reel dashboard (2026-10-10)

Report: `docs/phase-reports/PHASE_14_ADMIN_REEL_DASHBOARD.md`.

| Check                                                        | Result                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `tests/unit/admin/reel-dashboard.test.tsx`                   | PASS, 10. Covers: video preview and download links; caption, score reasons and reaction text; approve, reject and retry controls; failure diagnostics; publishing-state explanations (5 states); no session identifiers; API call and refresh on approve; refusal shown as an alert; axe clean; typed confirmation sent only when enabling auto-publish; changed thresholds sent; render detail with event history |
| `tests/integration/reel-admin.test.ts`                       | PASS, 4. Covers: the full journey through the admin API with no DB edits beyond test setup; local videos refused for publishing with a Blob message; approve → published with permalink in the history, reject final, all audited; thresholds validated, audited, used by new reels and resettable; render detail scoped to its own events                                                                         |
| Unit total                                                   | **638/638** (48 files)                                                                                                                                                                                                                                                                                                                                                                                             |
| Integration total                                            | **192/192** (11 files)                                                                                                                                                                                                                                                                                                                                                                                             |
| `next build` (isolated copy)                                 | PASS on retry. The first attempt failed in `next/font` fetching Google Fonts (transient network; same code built minutes later); Google Fonts reachable (HTTP 200)                                                                                                                                                                                                                                                 |
| HTTP smoke test (`next start` on a throwaway DB, curl only)  | `/admin/reels` 307 → sign-in when signed out; 200 for the admin with all sections; detail 200 with render history and reaction text; bad id 404; no session identifiers in HTML; threshold update 200; unconfigured credential check 409 with message; CSP `media-src 'self' blob:`. Server stopped, DB dropped                                                                                                    |
| Lint, types, format                                          | PASS (stale `.next/types` message only)                                                                                                                                                                                                                                                                                                                                                                            |
| Real-browser use (playback, layout, keyboard, screen reader) | **NOT RUN** (owner restriction)                                                                                                                                                                                                                                                                                                                                                                                    |

## Phase 15 — Reel pipeline end-to-end automation (2026-10-10)

Report: `docs/phase-reports/PHASE_15_PIPELINE_TESTING.md`. Synthetic fixtures and mocked platform responses only; **no video was uploaded to Instagram** and no real render ran.

Actual output: `TEST_DATABASE_URL=… npx vitest run --config vitest.integration.config.ts tests/integration/reel-pipeline.test.ts --reporter=verbose`.

```
 ✓ 1. weak stats produce a suitable sarcastic reaction 723ms
 ✓ 2. high stats produce a suitable praising reaction 411ms
 ✓ 3. a rare pet combined with weak stats triggers a contextual reaction 417ms
 ✓ 4. the final video matches the authoritative character data 445ms
 ✓ 5. a renderer outage does not break gameplay 605ms
 ✓ 6. duplicate events do not generate duplicate reels 579ms
 ✓ 7. invalid media is rejected before publishing 485ms
 ✓ 8. an upload processing delay is handled correctly 562ms
 ✓ 9. invalid credentials do not cause a false success message 609ms
 ✓ 10. a duplicate publishing request does not republish content 579ms
 ✓ 11. approval-required mode blocks unapproved videos 784ms
 ✓ 12. disabling automatic publishing prevents new automatic publication attempts 919ms
 ✓ 13. private visitor data never appears in published videos 507ms
 ✓ 14. unlicensed or unapproved media assets are rejected by the production asset checklist 247ms
 Test Files  1 passed (1)
      Tests  14 passed (14)
```

Expected warnings in that run, part of the scenarios: `reel_render_failed` / `reel_render_error` (renderer outage, invalid media) and `publish_instagram_error { stage: 'create', kind: 'auth', code: 190 }` (invalid credentials). None contains a token, IP or visitor data.

| Check                                                    | Result                                                                                                                                                          |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/unit/reels/media.test.ts`                         | PASS, 12 (valid H.264/HEVC; rejects non-MP4, empty, not fast start, VP9, no audio, Opus, landscape, too short, too long, truncated; size limit without reading) |
| `tests/unit/reels/assets.test.ts`                        | PASS, 5 (repo passes with 5 assets; unlisted, replaced, unapproved file and unlisted font rejected; missing file reported)                                      |
| `npm run assets:check`                                   | `Asset checklist passed (5 assets).`                                                                                                                            |
| Unit total                                               | **655/655** (50 files)                                                                                                                                          |
| Integration total                                        | **206/206** (12 files)                                                                                                                                          |
| Fresh-copy `tsc` (app and tests)                         | exit 0, no messages                                                                                                                                             |
| `next build` (isolated copy)                             | PASS; shared first-load JS 103 kB, `/spin` 132 kB (unchanged)                                                                                                   |
| Lint, format                                             | PASS                                                                                                                                                            |
| `npm audit --omit=dev` / `npm audit`                     | 0 / 5 high (unchanged dev-only chain)                                                                                                                           |
| Real Remotion render, Blob upload, Instagram publication | **NOT RUN** (browser restriction; no credentials)                                                                                                               |

## Owner analytics (2026-10-11)

Doc: `docs/ANALYTICS.md`. ADR-035.

| Check                                                       | Result                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/unit/analytics/normalize.test.ts`                    | PASS (config, paths, referrer domain only, UTM tokens, devices, bots, DNT/GPC, trusted country, attribution, counters per view, ranges, static authorisation guarantees)                                                                                                                                                                                                                                               |
| `tests/unit/analytics/client.test.tsx`                      | PASS (inactive until enabled; first page = visit; admin not counted; shares; attribution header; **no cookie or storage writes**; beacon failure safe; page view; axe clean; policy disclosure only when enabled). 23 unit tests in total                                                                                                                                                                              |
| `tests/integration/analytics.test.ts`                       | PASS, 11 (aggregates without IP or UA; internal navigation not a visit; 11 rejection cases store nothing; shares; 200-key cap; rate limit at 120; DB failure swallowed; attribution on, off, junk and DNT with games unaffected; untrusted country ignored; report totals and channels with retry and resume not double counted; out-of-range excluded; unknown country and notes; retention and cron; DB constraints) |
| Unit total                                                  | **678/678** (52 files)                                                                                                                                                                                                                                                                                                                                                                                                 |
| Integration total                                           | **217/217** (13 files)                                                                                                                                                                                                                                                                                                                                                                                                 |
| Migration on a throwaway DB + drift check                   | PASS                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Lint, `tsc` (app and tests)                                 | PASS                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `npm run format:check`                                      | Code PASS; fails only on the owner's unformatted `docs/SpinDestiny_Launch_Plan_and_Claude_Tasks.md` (not modified)                                                                                                                                                                                                                                                                                                     |
| `next build` (isolated copy), analytics off and on          | PASS; shared first-load JS 103 kB, `/spin` 132 kB                                                                                                                                                                                                                                                                                                                                                                      |
| HTTP smoke (`next start`, analytics on, throwaway DB, curl) | Privacy disclosure present; page-view beacon 204 → counters only; cross-site 204 → nothing; session start stored `ig/referral/IN`; `/admin/analytics` 307 signed out, 200 for admin with funnel, channels and countries. Server stopped, DB dropped                                                                                                                                                                    |
| Real browser                                                | **NOT RUN** (restriction)                                                                                                                                                                                                                                                                                                                                                                                              |
