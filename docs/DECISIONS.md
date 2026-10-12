# SpinDestiny — Architecture Decision Log

> Decisions are recorded here as they are made. Each entry includes the context, options considered, the decision taken, and its rationale.

---

## ADR-001: Framework — Next.js 15 App Router

**Date:** Phase 0
**Status:** Accepted

**Context:** Need a full-stack TypeScript framework with SSR for SEO, route handlers for API, and a strong ecosystem.

**Decision:** Next.js 15 with App Router.

**Rationale:** Matches the specification. App Router enables server components (reduced client JS), route-collocated API handlers, and built-in image/font optimisation. Vercel is the default deployment target with native Next.js support.

---

## ADR-002: CSS Framework — Tailwind CSS 4

**Date:** Phase 0
**Status:** Accepted

**Context:** Need a utility-first CSS system with design token support.

**Decision:** Tailwind CSS 4 (CSS-based config via `@theme`, no `tailwind.config.ts`).

**Rationale:** Tailwind 4 is the current release. CSS-based configuration is cleaner for design tokens and dark mode. No runtime overhead.

---

## ADR-003: Database — PostgreSQL 16 + Prisma 7

**Date:** Phase 0
**Status:** Accepted

**Context:** Need a relational database with migrations, type safety, and indexed queries for leaderboards.

**Decision:** PostgreSQL 16 with Prisma 7 ORM.

**Rationale:** As specified. Prisma provides typed queries, versioned migrations, and a single source of truth for the schema. Both packages pinned to matching v7 for stability (Prisma CLI v8 is still RC).

---

## ADR-004: Testing — Vitest + Playwright

**Date:** Phase 0
**Status:** Accepted

**Context:** Need unit testing (fast, Node-based) and end-to-end testing.

**Decision:** Vitest for unit/integration tests; Playwright for E2E.

**Rationale:** Vitest is compatible with the ESM-first Next.js stack. No JSDOM boot cost for pure logic tests. Playwright is the industry standard for reliable cross-browser E2E.

---

## ADR-005: Production rate limiting — Upstash Redis (optional)

**Date:** Phase 0
**Status:** Accepted

**Context:** In-memory rate limiting doesn't survive across multiple server instances (Vercel serverless).

**Decision:** Use `@upstash/ratelimit` backed by Upstash Redis KV for production. Fall back to in-memory for local dev if env vars are absent.

**Rationale:** Upstash Redis is serverless-compatible, has a free tier suitable for MVP, and avoids the need to provision a Redis server.

---

## ADR-006: Deployment — Vercel + managed PostgreSQL

**Date:** Phase 0
**Status:** Accepted

**Context:** Need a hosting provider with native Next.js support and a managed database.

**Decision:** Vercel for hosting; a managed PostgreSQL from the Vercel Marketplace (e.g. Neon) or Supabase. (Vercel Postgres is no longer offered as a first-party product.)

**Rationale:** Zero-config Next.js deployment. Both Neon and Supabase support Prisma and are compatible with Vercel's connection pooling. The application is portable to other providers.

---

## ADR-007: `--turbopack` build flag

**Date:** Phase 0
**Status:** Decided — dev only

**Context:** `create-next-app` adds `--turbopack` to both `dev` and `build` scripts.

**Decision:** Keep `--turbopack` for `dev` (faster HMR), remove from `build` (Turbopack build is still experimental).

**Rationale:** Turbopack dev is stable in Next.js 15. Turbopack production builds remain experimental. Standard webpack build is more reliable for production.

---

## ADR-008: Single dark theme

**Date:** Phase 1 (2026-10-10)
**Status:** Accepted

**Context:** The art direction calls for midnight backgrounds with violet/cyan accents and gold reserved for rarity.

**Decision:** Ship one dark theme (`color-scheme: dark`). No light mode in the MVP. Tokens live in `src/app/globals.css` under `@theme`. Cyan marks heroes and numeric stat wheels, violet marks villains and trait wheels, gold is used only for rarity.

**Rationale:** A second theme doubles contrast verification for no product gain at this stage. Text tokens were chosen to meet WCAG AA on the night and surface colours; verified by axe and Lighthouse (see TEST_REPORT.md).

---

## ADR-009: Typography — Grenze + Atkinson Hyperlegible

**Date:** Phase 1 (2026-10-10)
**Status:** Accepted

**Decision:** Grenze (display) and Atkinson Hyperlegible (body), both SIL OFL 1.1, self-hosted at build time via `next/font/google` so no request goes to Google at runtime.

**Rationale:** Grenze gives a fantasy voice without the overused Cinzel/Trajan look; Atkinson Hyperlegible was designed for low-vision legibility, which suits the accessibility target.

---

## ADR-010: Honest scaffolding for unbuilt features

**Date:** Phase 1 (2026-10-10)
**Status:** Accepted

**Decision:** Routes whose functionality belongs to later phases render real explanatory content and an explicit "not available yet" notice instead of mock data. Spin buttons are rendered disabled. Leaderboards and featured characters show empty states. The only demonstration content is `/characters/demo`, labelled as a sample on the page, unscored, and `noindex`. `/characters/[id]` prerenders only `demo` (`dynamicParams = false`) so every other id is a true HTTP 404. This is replaced by database lookups in the leaderboards phase.

**Rationale:** The spec forbids fabricated results, rankings, testimonials or counts.

**Update (Phase 5, owner decision 2026-10-10):** as this ADR anticipated, the sample is replaced by database lookups. `/characters/demo` was removed (it is now a 404 like any non-public id) and the leaderboards and home "Featured characters" show real completed characters. See ADR-025.

---

## ADR-011: Local database port and Compose compatibility

**Date:** Phase 1 (2026-10-10)
**Status:** Accepted

**Context:** Phase 0 bound the dev database to host port 5433 and the documented setup in practice depended on an unrelated, already-running Postgres container on that port. On the original dev machine only Compose v1.29.2 is installed (no v2 plugin).

**Decision:** `docker-compose.yml` binds `127.0.0.1:${SPINDESTINY_DB_PORT:-5434}`, with explicit container (`spindestiny-db`) and volume (`spindestiny_pgdata`) names. `scripts/db-up.sh` (`npm run db:up`) starts the same container with plain `docker run` when no Compose is available. `prisma/config.ts` loads `.env.local`/`.env` so Prisma CLI commands work from a fresh checkout; real environment variables take precedence.

**Rationale:** Both `docker-compose` v1.29.2 and `docker compose` v2 accept this file; v1.29.2 was verified to create and start the container. Binding to localhost avoids exposing the dev database on the network. A non-default port avoids clashing with a native Postgres on 5432 or other containers on 5433.

---

## ADR-012: Scoped Claude Code project permissions

**Date:** Phase 1 (2026-10-10)
**Status:** Accepted

**Context:** Phase 0 committed `.claude/settings.json` with blanket allows (`rm:*`, `curl:*`, `chmod:*`, `git:*`, `docker:*`, `npm:*`, `npx:*`, …). These apply to every developer who clones the repo and would let an agent delete files, push, fetch arbitrary URLs or run arbitrary packages without a prompt.

**Decision:** Allow only the read-only or project-scoped commands the workflow uses (`npm run`, `npm ci`, named `npx` tools, read-only `git` and `docker` inspection). Explicitly deny destructive operations (`rm -rf`, force push, hard reset, `git clean`, volume removal, `db:reset`) and reading real env files. Anything else still works but asks for confirmation. Personal overrides belong in the gitignored `.claude/settings.local.json`.

---

## ADR-013: Game rules version 1

**Date:** 2026-10-10
**Status:** Approved by owner; engine implemented in Phase 2 (`src/lib/generation/rules-v1.ts`, v1 hash `562b54ee…3206` locked by test)

**Decision:** Adopt the rules in `docs/GAME_RULES.md` as rules version 1: weighted stat bands, 12-option trait wheels in four tiers with bonuses 0/4/10/20, `score = statTotal + traitBonus` (6–680), and rarity derived from score with thresholds 310/350/400/440. Rarity is never rolled independently.

**Verification:** Tier probabilities were computed exactly by integer convolution (Common 59.5464%, Uncommon 21.7952%, Rare 14.3156%, Epic 3.5024%, Legendary 0.8405%), independently re-derived, and confirmed by a 400,000-sample simulation. Phase 2 tests recompute them from the config.

---

## ADR-014: Session lifecycle and publication

**Date:** 2026-10-10
**Status:** Approved by owner, including the details below (confirmed 2026-10-10)

**Decision:**

- The full character is generated and persisted when a session starts. Reveals only expose stored values.
- Unfinished sessions are resumable by the same visitor and keep their predetermined results.
- Only completed characters (all 11 wheels revealed) are public or leaderboard-eligible. Abandoned and expired sessions are never auto-published.
- Retries and double clicks are idempotent; one session can never produce a second character (DB unique constraint).
- Unfinished sessions can be resumed for 7 days after start; then they expire. Data from expired, unfinished sessions is deleted 30 days after expiry, subject to the final privacy implementation and applicable retention requirements.
- One open session per visitor: starting again resumes the open session.
- Session starts and reveals are rate limited with configurable values (initially 10 new sessions per hour per IP, at most 3 per minute; 60 reveal requests per minute per session). See ADR-018.

**Consequence (accepted by owner for the free MVP):** Because unfinished characters are never published, a visitor can abandon a session after a poor reveal and start another. One open session per visitor and per-IP limits reduce this but cannot eliminate it: clearing cookies, private browsing or switching networks bypasses them. Recorded in `SECURITY_THREAT_MODEL.md`.

---

## ADR-015: Leaderboard compatibility and seasons

**Date:** 2026-10-10
**Status:** Approved by owner

**Decision:** Characters store `rulesVersion`, `rulesHash` and `season` (starting at 1). Cosmetic changes keep the same season. A change that materially affects scoring, odds or ranking fairness must be proposed with a new season or separate leaderboard and approved before implementation. Existing characters are never rescored.

---

## ADR-016: Deterministic leaderboard order

**Date:** 2026-10-10
**Status:** Approved by owner

**Decision:** All boards order by `score DESC`, then `createdAt ASC` (generation time, at session start), then `id ASC`, backed by matching partial composite indexes and keyset pagination on `(score, createdAt, id)`.

**Considered and rejected:** tie-breaking by `completedAt`. The owner kept the previously approved `createdAt` order. Accepted consequence: a character completed later can rank above an already-listed character with the same score if it was generated earlier.

---

## ADR-017: Visual redesign deferred

**Date:** 2026-10-10
**Status:** Owner decision

**Decision:** No visual redesign until all planned product functionality is complete. New UI in later phases reuses the Phase 1 design system.

---

## ADR-018: Configurable rate limits

**Date:** 2026-10-10
**Status:** Approved by owner (initial values); implementation in Phase 3

**Decision:** Rate limits are configuration, not constants. Initial values:

| Limit               | Key               | Initial value                     |
| ------------------- | ----------------- | --------------------------------- |
| Start a new session | HMAC of client IP | 10 per hour, at most 3 per minute |
| Reveal / complete   | Session id        | 60 per minute                     |

Values are read from server configuration with these defaults, validated at startup, and can be changed without a code change. Resuming an existing open session does not count against the "new session" limit.

**Limitations of IP-based controls (documented, accepted):** many mobile users in India share carrier NAT addresses, so one IP can represent many people; conversely one person can use several IPs. IP limits are therefore a coarse abuse brake, not identity. To avoid blocking legitimate users: the per-IP limit applies only to _creating_ sessions (not to playing one), limits are generous, a blocked request returns 429 with `Retry-After` and a plain-language message, and the per-session limit protects reveals independently of IP.

**Tuning:** monitor 429 counts per limit and the session-to-completion ratio (aggregate counts only, no per-user tracking). Raise limits if legitimate users hit them; lower them only with evidence of abuse. Every change is recorded here with its date and reason.

**Testing:** integration tests inject small limits (e.g. 2 per minute) to verify 429 + `Retry-After`, window reset, that resuming does not consume the new-session budget, and that one session's reveals don't affect another's. Raw IPs are never stored; the HMAC key comes from a server secret (new env var in Phase 3).

---

## ADR-019: Name generation is outside the scoring rules

**Date:** 2026-10-10
**Status:** Approved by owner (2026-10-10), including the word lists in `docs/NAME_LISTS.md`. Not legally cleared; see `LAUNCH_CHECKLIST.md`.

**Decision:** Character names are `{Title} {Given name} the {Epithet}`, each part picked uniformly with the same secure random source. Word lists live in their own module, separate from the rules config, and are **not** part of the rules hash. The generated name is stored as text on the character, so adding, removing or editing list entries never changes existing characters, scores, rarity or leaderboards and does not require a new season.

---

## ADR-020: Partial indexes via Prisma preview feature; id format

**Date:** 2026-10-10
**Status:** Accepted (implementation choice within approved Phase 2 scope)

**Context:** The approved leaderboard indexes are partial (`WHERE "completedAt" IS NOT NULL AND "hiddenAt" IS NULL`). Indexes added as raw SQL outside the Prisma schema would be reported as drift and dropped by later `prisma migrate dev` runs.

**Decision:**

- Declare the partial indexes in `schema.prisma` using Prisma 7.10's `partialIndexes` preview feature. Verified that it generates `CREATE INDEX … WHERE (…)` as planned. Preview status means syntax may change on a Prisma upgrade; the migration test catches that.
- Keep `CHECK` constraints as raw SQL appended to the migration (Prisma does not model them).
- Public ids: 12 lowercase base36 characters (instead of the earlier base62 proposal).
- ~~…so Postgres and JavaScript order ids identically regardless of database collation.~~ **Corrected by ADR-021:** this claim was wrong. Locale-sensitive collations can order valid ids differently (Danish ICU sorts `aa…` after `zz…`). The id format alone does not guarantee matching order; the column collation does.
- Always pass `--config prisma/config.ts` to Prisma CLI commands. Without it, `prisma migrate diff` in 7.10 exits 0 with no output even when it could not run, which would make a drift check falsely pass. The migration test asserts the diff command ran (`--exit-code`, exit 0 means empty).

---

## ADR-021: Leaderboard ordering contract (id collation)

**Date:** 2026-10-11
**Status:** Proposed by implementation, awaiting owner approval. Corrects ADR-020. Does not change the approved order (ADR-016).

**Context:** ADR-020 claimed fixed-length lowercase base36 ids sort identically in Postgres and JavaScript "regardless of database collation". That is false: a column without an explicit collation inherits the database default, and locale-sensitive collations reorder valid ids. Verified on PostgreSQL 16: under `da-x-icu`, `aa0000000000` sorts after `zz0000000000`; under `"C"` and in JavaScript it sorts second. Managed Postgres providers choose their own default collation, so production cannot rely on it.

**Decision (production ordering contract):**

| Key         | Type and semantics                                                             | SQL               | TypeScript (`compareLeaderboard`)           |
| ----------- | ------------------------------------------------------------------------------ | ----------------- | ------------------------------------------- |
| `score`     | integer, descending                                                            | `score DESC`      | `b.score - a.score`                         |
| `createdAt` | `timestamp(3)` (UTC, millisecond precision), ascending                         | `"createdAt" ASC` | `a.createdAt.getTime() - b…`                |
| `id`        | ASCII `[0-9a-z]{12}` (CHECK), byte order via column collation `"C"`, ascending | `id ASC`          | UTF-16 code-unit `<`, never `localeCompare` |

- `"Character"."id"` is declared `COLLATE "C"` (migration `20261011000000_character_id_collation`). The primary key and both partial leaderboard indexes inherit it, so the index order is byte order and matches the query.
- For ASCII strings, byte order (`"C"`) and JavaScript code-unit order are identical, independent of the database's default collation, encoding (any ASCII-compatible encoding) or locale provider.
- Phase 3 queries must use `ORDER BY score DESC, "createdAt" ASC, id ASC` with **no** `COLLATE` override, so they use the column collation and the leaderboard indexes. Keyset pagination must use the expanded predicate `score < $s OR (score = $s AND ("createdAt" > $t OR ("createdAt" = $t AND id > $id)))` (a row-value comparison cannot express the mixed DESC/ASC order).
- Prisma cannot express column collations; the raw-SQL migration is not reported as drift (verified by `migrate diff --exit-code`).

**Verification:** the migration test creates its database with a deliberately locale-sensitive default (`LOCALE_PROVIDER icu ICU_LOCALE 'da'`), confirms that default really reorders the test ids (sensitivity check), checks via the catalog that `id` and the id key of `Character_pkey`, `character_board_all` and `character_board_side` use `"C"`, and checks that SQL ordering and keyset pagination over tied rows with hostile ids equal the TypeScript comparator. With the collation migration removed, 5 of these tests fail (verified). A unit test pins code-unit (not locale) comparison in the comparator.

**Operational requirement:** production depends only on the built-in `"C"` collation, which every PostgreSQL installation has. Only the test fixture needs ICU (to create the Danish-default database); the official `postgres:16` images used locally and in CI include it.

---

## ADR-022: Timestamp precision and time zone contract

**Date:** 2026-10-11
**Status:** Accepted (owner asked to keep timestamp precision consistent between PostgreSQL and JavaScript)

**Decision:**

- Timestamp columns are `timestamp(3)` holding UTC at millisecond precision, matching JavaScript `Date`.
- The application sets `createdAt`, `expiresAt` and `completedAt` explicitly from one `Date` per operation (e.g. a session and its character share the same `createdAt`; `expiresAt = createdAt + 7 days`), rather than using database defaults. Database `now()` has microsecond precision and is rounded on storage, which would make app-side and stored values differ.
- Leaderboard cursors carry `createdAt` as integer epoch milliseconds read back from the database, so keyset comparisons are exact.
- Application database access goes through Prisma (UTC). Raw SQL uses Prisma's tagged `$queryRaw`, not a separate `pg` client. Integration tests deliberately run with a non-UTC process time zone (`Asia/Kolkata`) to catch time zone bugs; tests that use `pg` directly only compare values written through `pg`.
- Verified on PostgreSQL 16: `.0005` rounds to `.001`; node-postgres on a non-UTC host stores local wall-clock time in timezone-less columns. Details: `OPERATIONS_RUNBOOK.md`.

---

## ADR-023: Session tokens, idempotency and failure modes (Phase 3)

**Date:** 2026-10-11
**Status:** Accepted (implementation choices within the approved Phase 3 scope)

**Decisions:**

- **Cookie token = HMAC(APP_HMAC_SECRET, idempotency key).** Deterministic, so concurrent or retried "start" requests with the same key all receive the same cookie and exactly one session is created (unique index on the hashed key). The database stores only SHA-256 hashes of the token and the key. Consequence: the idempotency key is a credential; clients keep it in memory only (docs/API.md). Rotating `APP_HMAC_SECRET` invalidates existing cookies (unfinished sessions can no longer be resumed).
- **One open session per visitor:** a start request with a cookie for an open session resumes it, whatever idempotency key is sent.
- **Rate limits count distinct members** in fixed windows: new sessions are counted per hashed IP by idempotency key (so retries are free); reveals are counted per session per request. Values come from configuration (ADR-018).
- **Admission is atomic** (correction, 2026-10-11): one store operation checks every window and records the member only if all of them allow it, so concurrent requests cannot all pass a check before any is recorded. Upstash: a single Lua `EVAL` (Redis runs scripts without interleaving; keys share a `{bucket}` hash tag). In memory: synchronous check-and-record within one process. A member already counted in a window is admitted again without using budget. Denied attempts are not recorded. A new session's slot is reserved at admission, so a creation that then fails with a database error still uses it until the window ends.
- **Fail-open rate limiting:** if the rate-limit store errors (e.g. Upstash outage), the request is allowed and `rate_limit_store_error` is logged. Rate limits are an abuse brake, not a security boundary.
- **Without Upstash**, limits are per server instance (in memory). Production logs a warning at startup.
- **Fixed windows** allow a burst of up to twice a limit across a window boundary (the end of one window plus the start of the next). Accepted for an abuse brake; a sliding window would need a different data structure.
- **Reveal/complete** lock the session row (`SELECT … FOR UPDATE`) inside a transaction, so concurrent requests cannot lose a reveal or set `completedAt` twice. Revealing the last wheel completes the character.
- **Expiry** is applied lazily on access (status becomes `EXPIRED` at `expiresAt`) and by the cleanup job (`npm run db:cleanup`), which also deletes expired, unfinished sessions 30 days after expiry. Scheduling the job belongs to deployment (Phase 11).
- **Leaderboard ranks** are computed with an index-backed `count` of rows ahead of the cursor. Cost grows with page depth; acceptable for MVP, revisit with real traffic.
- **Client IP** for rate limiting comes from `x-real-ip` / first `x-forwarded-for` entry. Trustworthy on Vercel; on other hosts clients can spoof it, which only spreads one abuser across buckets.

---

## ADR-024: Spin experience client (Phase 4)

**Date:** 2026-10-11
**Status:** Accepted (implementation choices within the approved Phase 4 scope)

**Decisions:**

- **Uses the Phase 3 API unchanged** (`docs/API.md`); no new endpoints, schema changes or client-side generation. `src/lib/client/spin-api.ts` retries only network errors, timeouts and 5xx (bounded, with backoff) because every endpoint it calls is idempotent on the server; 4xx, 410 and 429 are never retried automatically.
- **Idempotency key:** created with `crypto.randomUUID()` when a start is first attempted, held in a React ref only, reused for every retry of that start, discarded after success. Never stored, logged or put in a URL. If `randomUUID` is unavailable (insecure context), the start fails with a clear message.
- **State:** a pure reducer (`src/lib/client/spin-state.ts`). Wheel states `idle → pending → spinning → revealed`, plus `failed`. Results are displayed only in `revealed`; merges are monotonic so out-of-order responses never hide a revealed wheel; the card appears only when the server reports `completed` with a character and every wheel has finished revealing. Score and rarity are copied from the server, never recalculated.
- **De-duplication:** the reducer's status guard plus a synchronous in-flight set (covers two calls in the same tick before React re-renders).
- **Animation:** CSS keyframes only (no animation library). The reel mounts only after the server's response and its last frame is the server's value; frames are a deterministic function of that value. `animationend`/`animationcancel` or a bounded fallback timer (duration + 500 ms) finishes it, so a wheel can't stay stuck. With `prefers-reduced-motion: reduce` the reel never mounts and results appear directly (a CSS guard backs this up).
- **No 404 on first visit:** the `/spin` server component checks only whether an `sd_session` cookie is present (its value stays HttpOnly) and the client skips `GET /api/sessions/current` when there is none. A stale cookie (expired or unknown) still produces one 410/404, by design.
- **Sharing:** canonical URL `/characters/{id}` on `NEXT_PUBLIC_SITE_URL` (falling back to the page origin); native share, then clipboard, then a manual-copy field; a dismissed share sheet is not reported as an error. **Dependency:** the public character page that renders these links is Phase 5 scope; until it ships, shared links return 404.
- **Accessibility:** wheel buttons stay in the tab order (`aria-disabled` rather than `disabled` once a session exists) so focus is never lost; `aria-busy` while spinning; a polite live region announces spins, results and completion; focus moves to the first wheel after starting and to the character name on completion.
- **Test-only dependencies:** `@testing-library/react`, `@testing-library/dom`, `@testing-library/jest-dom` (dev only; not in the production bundle).

---

## ADR-025: Public character pages and leaderboards (Phase 5)

**Date:** 2026-10-10
**Status:** Accepted. Product choices approved by the owner on 2026-10-10 (sample page removed, home features the top 3, generated OG image, creation date and ranks shown); the rest are implementation choices within the Phase 5 scope.

**Decisions:**

- **Same data access as the API, no HTTP round trip.** Server components call `src/lib/server/public-data.ts`, which wraps the functions behind the API: `findPublicCharacter` (`src/lib/characters/public-query.ts`, now also used by `GET /api/characters/{id}`), `listLeaderboard` and the new `leaderboardRank` (`src/lib/leaderboard/query.ts`). React `cache` deduplicates lookups within a request (layout, metadata, page). No API contract, schema, ordering, season or scoring change.
- **Real HTTP 404 with a loading state.** Visibility is decided in `src/app/characters/[id]/layout.tsx` before anything streams. Verified on a production build: `notFound()` in a page under `loading.tsx` is sent with status 200 (a soft 404), while the same check in the segment layout returns 404. Unknown, malformed, unfinished and hidden ids are indistinguishable (same 404 page, same API 404, same OG-image 404).
- **Ranks** are computed with `count(*)` over the same eligibility and the expanded `atOrBefore` predicate used for page ranks, so a character page's rank equals its leaderboard rank at query time. Only the current season is ranked; other characters show no rank.
- **Pagination UI** uses the existing opaque cursor in `?cursor=`, 25 rows per page, forward "Next page" plus "Back to the top" (keyset pagination has no cheap "previous"). A malformed or repeated cursor shows a recovery notice without querying; a valid cursor whose row was later hidden still works (position-based). Under the documented consistency model (API.md), pages never duplicate or reorder rows; characters completed meanwhile can shift later ranks.
- **Loading and failure states:** `/characters/[id]` has a `loading.tsx`. The leaderboards render their header, tabs and ranking rules at once and stream the rows behind a `<Suspense>` boundary keyed by the cursor (skeleton plus a "Loading leaderboard…" status). **Deviation from the gate's wording ("`loading.tsx`"), same intent:** with a route-level `leaderboards/loading.tsx`, Firefox intermittently dropped a "Next page" click made shortly after the page loaded (same route, new search params), sometimes leaving navigation stuck until reload. Measured on production builds with the same data: 4 of 40 first clicks lost with `loading.tsx`, 0 of 40 with no loading state, 0 of 50 with the keyed boundary; Chromium was unaffected, as were tab, row, character-page and home links (0 of 20 each). Likely a Next.js/React interaction; not investigated upstream. A failed leaderboard or featured query renders an inline, retryable message and logs only the route and error message (no request data), mirroring the API.
- **Absolute URLs** (share link, canonical, `og:url`) use `NEXT_PUBLIC_SITE_URL` when set (required in production) and otherwise the request origin, accepting only a well-formed host; `og:image` uses the root `metadataBase`.
- **OG image:** `opengraph-image.tsx` with the built-in `next/og` (no new dependency), 1200×630: crest, alignment, rarity, name, score. Character pages are indexable; the sample page's `noindex` went with it.
- **Home "Featured characters"** is the top 3 of the all-characters board, streamed behind a Suspense skeleton and rendered per request (`connection()`), so no data is baked into the build.
- **Caching:** all public data pages are dynamic per request; no CDN caching was added (moderation in Phase 6 must be able to hide a character immediately). Revisit with real traffic (Phase 8).

**Known costs (measured on 50,000 rows, `EXPLAIN ANALYZE`):** first pages use the partial indexes (index-only scan, ≈0.05 ms). A cursor 25,000 rows deep still uses the index but applies the expanded OR predicate as a filter (≈11 ms; ADR-021 limitation). Rank counts are O(rank): the planner picks a sequential scan for deep ranks on the combined board (≈13 ms) and the indexes when selective. Acceptable for the MVP; recorded for the Phase 8 performance pass.

---

## ADR-026: Antihero alignment, rules version 2 and reveal order (Phase 4 Amendment A)

**Date:** 2026-10-10
**Status:** Accepted 2026-10-10. The owner approved the amendment with **Option A** (rules v2 in season 1, an explicit exception to the `GAME_RULES.md` season clause). Implemented; see `TEST_REPORT.md`, Phase 4 Amendment A.

**Context:** The automated roulette (see `IMPLEMENTATION_PLAN.md`, Phase 4 Amendment A) adds a third alignment with new odds, a fixed reveal order with alignment last, and a player choice for Antiheroes. Alignment weights are part of the rules hash, and `GAME_RULES.md` ("Changing the rules") requires any change to odds to be proposed with a new season or a separate leaderboard.

**Proposal:**

- **Rules version 2** = version 1 with alignments Hero 4,000 / Villain 4,000 / Antihero 2,000 (of 10,000). Stat bands, trait pools, tiers, bonuses, the score formula, rarity thresholds and names are unchanged; alignment never affects the score. Only new sessions use v2. `rules-v1.ts` and its hash (`562b54ee…3206`) stay locked and unchanged. Existing characters keep `rulesVersion` 1 and are never changed, rescored or reranked. **Unfinished sessions keep their original rules version** (resolved per character from the stored `rulesVersion`): sessions open at deployment finish under v1, as Hero or Villain only. (Owner-confirmed.)
- **Season: open, owner decision required.** The "Changing the rules" clause in `GAME_RULES.md` (new season or separate leaderboard for changed odds) is **not overridden**. Two options:
  - **Option A, recommended (least disruptive), a proposed exception needing explicit approval:** v2 in season 1. The all-characters ranking depends only on score, whose distribution is identical in v1 and v2. Side boards stay score-ranked within one alignment; Hero and Villain arrivals drop from 50% to 40% each, with no score effect.
  - **Option B, complies as written:** v2 starts season 2. Every leaderboard query filters on `CURRENT_SEASON`, so all existing characters would leave the boards and the home "Featured" section; their pages still resolve but show no rank. Keeping them visible needs season-archive views (new scope).

  Comparison table: `IMPLEMENTATION_PLAN.md`, Phase 4 Amendment A, Decisions.

- **Leaderboard membership (owner-confirmed):** Antiheroes appear on "All characters" only, never on the Hero or Villain board; there is no Antihero board. Character pages show an overall rank only. Leaderboard order, tie-breaks and scoring are unchanged; no query, index or ordering change (ADR-016, ADR-021).
- **Antihero path:** a player decision, `SAVE` or `DESTROY`, stored in `Character.antiheroPath`, enforced by CHECK constraints (only for Antiheroes; required once an Antihero is completed). It is set through a new idempotent endpoint under the session row lock: first submission wins, the same path repeats with 200, a different path returns 409. **Assumption: permanent once confirmed.** It completes the character, which only then becomes public. It never changes stats, score, rarity or rank.
- **Reveal order** is a server rule: stats, then traits, then alignment. An out-of-order reveal returns 409. This is the only non-additive API change; the bundled client is the only consumer.
- **Schema migration:** two migrations (the enum value first, then the column and constraints), no backfill, existing rows valid as they are. The local dev database receives them with `npm run db:migrate`.

**Alternatives considered:**

- Season 2 for v2: kept as Option B above, not rejected; the owner decides.
- Placing Antiheroes on the hero or villain board: rejected, as it silently misclassifies them.
- A separate Antihero board: possible later, and additive.
- Random Antihero paths: rejected, because the spec makes it a player decision.

---

## ADR-027: First-party admin sessions instead of NextAuth (Phase 6)

**Date:** 2026-10-10
**Status:** Accepted (owner decision 2026-10-10). Supersedes the "Auth: NextAuth v5" line in `ARCHITECTURE.md`.

**Context:** The architecture named NextAuth v5 for admin sign-in, but v5 is still a pre-release (`5.0.0-beta.32`), and its credentials provider requires JWT sessions, which can't be revoked server-side before expiry. The app already has a tested pattern for opaque, hashed session tokens.

**Decision:**

- **Admin accounts:** `AdminUser`, with the email stored lower-case (CHECK) and the password hashed with Node's built-in scrypt (N = 2^15, r = 8, p = 1, 16-byte salt, 64-byte key; parameters stored per hash). Minimum 12 characters. Created or reset only by `npm run db:seed`; there is no sign-up.
- **Sessions:** a 32-byte random token in the `sd_admin` cookie (HttpOnly, SameSite=Strict, Secure in production, Path=/, 8 h absolute). The database stores only its SHA-256 hash (`AdminSession`). Sign-out revokes it, and disabling an admin ends their sessions.
- **Sign-in protection:**
  - 5 failures lock the account for 15 minutes
  - 10 attempts per 15 minutes per hashed IP and per hashed email (existing atomic limiter)
  - the same 401 for an unknown email, a wrong password and a lockout
  - a dummy hash check for unknown emails, so timing reveals nothing
- **Authorisation:** every admin page (`requireAdmin`) and admin API validates the session in the database. `src/middleware.ts` only redirects cookie-less requests early.
- **CSRF:** SameSite=Strict, an Origin / `Sec-Fetch-Site` check, and JSON-only bodies (415 otherwise). No token.
- **Audit:** every admin mutation, plus sign-in, sign-out and failures, writes an `AuditEvent` in the same transaction. The table is insert-only via a database trigger.
- **Moderation:** hide or unhide completed characters (existing `hiddenAt`). Hiding closes open reports. Visitors report public characters with a reason only (no identity, no free text), at most 5 per hour per IP.

**Alternatives considered:** NextAuth v5 beta (pre-release, JWT not revocable) and NextAuth v4 (credentials provider also JWT-only, and older App Router support).

---

## ADR-028: Consent, contact relay and link-only UPI support (Phase 7)

**Date:** 2026-10-10
**Status:** Accepted (implementation choices within the Phase 7 scope; legal sufficiency pending counsel).

**Decisions:**

- **Operator details** (`OPERATOR_*`, `SUPPORT_*`, `GRIEVANCE_*`, `GOVERNING_LAW`, `POLICY_EFFECTIVE_DATE`) come from the server environment (`src/lib/server/business.ts`). Missing or invalid values are never filled in: pages show "not yet published (required before launch)", and `/admin` lists them as launch blockers.
- **Consent categories follow what actually exists.** Strictly necessary storage (`sd_session`, `sd_admin`, `sd_consent`, and the `sd-sound` preference the user requests) needs no consent. Advertising becomes a category only when `NEXT_PUBLIC_ADS_ENABLED=true`. With nothing optional today, there's no banner, and the policy says so.
  - When a category exists: the banner offers "Accept all" and "Reject non-essential" with identical styling, nothing is pre-ticked, and `/privacy-choices` (footer link) lets people change or withdraw at any time.
  - Choices are stored as `ConsentRecord` (policy version, choice, time; no IP) plus the `sd_consent` cookie.
  - `ConsentGate` renders optional content only after consent is granted.
- **Contact form:** relayed as plain-text email via SMTP (`nodemailer`, MIT-0; the transport the existing `.env.example` planned) and never stored.
  - Single-line fields reject CR/LF (header injection).
  - A honeypot and 5 messages per hour per IP limit abuse.
  - A privacy-notice acknowledgement is required; there's no marketing consent, because there's no marketing.
  - Without SMTP settings the form isn't shown.
- **UPI support** is a `upi://pay` link (payee and name, no amount) plus the UPI ID to copy. It's shown after a completed reveal and on the refunds page, only when both `UPI_ID` and `UPI_RECIPIENT_NAME` are valid.
  - No server route, no success state and no ledger. The text states the recipient, that support is voluntary, that it doesn't affect gameplay, that it isn't tax-deductible, and that payments can't be verified.
  - A QR code is deferred (it would need a new dependency).
- **Inventory integrity:** `src/lib/legal/cookie-inventory.ts` feeds the cookie policy. A unit test checks it against the cookie and storage names used in code.

---

## ADR-029: Static CSP, security headers, log redaction and dependency overrides (Phase 8)

**Date:** 2026-10-10
**Status:** Accepted (implementation within Phase 8). The dev-only audit findings need owner risk acceptance.

**Decisions:**

- **Static CSP** from `src/lib/server/csp.ts`, applied to every route by `next.config.ts`. `script-src` includes `'unsafe-inline'` because Next.js inlines its bootstrap scripts. Nonces would force per-request rendering of every page, including static ones. Additional origins come only from configuration (`ADS_ALLOWED_ORIGINS` when ads are enabled, `MEDIA_ALLOWED_ORIGINS`), and only plain `https://` origins are accepted.
- **HSTS and `upgrade-insecure-requests`** are sent only when `NEXT_PUBLIC_SITE_URL` is `https://…`. A local `next start` on `http://localhost` would otherwise pin HSTS to localhost and upgrade its own asset requests.
- **Other headers:** `X-XSS-Protection: 0` (the legacy auditor is gone and can cause harm), COOP `same-origin`, a restrictive Permissions-Policy, and `poweredByHeader: false`.
- **Logging:** all server logging goes through `logError`/`logWarning`, which redact emails, IPs, tokens and URL credentials. A test enforces this.
- **`overrides`** for patched transitive packages: `postcss` ^8.5.29 (Next pinned 8.4.31), `mysql2` ^3.24.5 and `deepmerge-ts` ^8.0.2 (both Prisma CLI). After the change, `prisma generate`, `validate` and every migration still pass. The `braces` chain under `eslint-config-next` has no fix and remains (dev-only).

---

## ADR-030: Consent-gated display-ad adapter (Phase 9)

**Date:** 2026-10-10
**Status:** Accepted (implementation). No ad network is approved or configured.

**Decisions:**

- **Off unless fully configured.** `AdSlot` (`src/components/ads/ad-slot.tsx`) renders only when all of these hold:
  - `NEXT_PUBLIC_ADS_ENABLED=true`
  - `NEXT_PUBLIC_AD_SCRIPT_URL` is an https URL
  - `NEXT_PUBLIC_AD_CLIENT` and `NEXT_PUBLIC_AD_SLOT_ID` are valid, real network-issued ids
  - the visitor has accepted advertising (`ConsentGate`)

  The script's origin must also be listed in `ADS_ALLOWED_ORIGINS` (CSP, ADR-029). Nothing is invented, and no placeholder ad is shown.

- **Placement:** one display unit at the natural break after the reveal, above the completed card. It never gates the character, and there are no rewarded ads.
- **Behaviour:** the unit is labelled "Advertisement" and reserves 250 px to limit layout shift.
- **Failure:** if blocked, failed or not loaded within 8 s, the slot collapses once. There are no retries and no impression or revenue events.
- **Tag format:** the unit uses the AdSense-style `<ins>` tag, the common format for this audience. Another network needs its own unit component behind the same gate.
- **Withdrawal:** withdrawing consent reloads the page (ADR-028), so the network's script stops.

---

## ADR-031: Authoritative spin events and the reel render pipeline (Phase 12)

**Date:** 2026-10-10
**Status:** Accepted (implementation). Owner decisions of 2026-10-10: Remotion for rendering, Vercel Blob for storage. Rendering has not been run (it needs headless Chrome; owner's browser restriction).

**Decisions:**

- **Event log, not screen recording.** `SpinEvent` is an insert-only log (an UPDATE trigger blocks edits). The session service appends to it in the same transaction as each server decision: `GENERATION_STARTED` (with the session), `ATTRIBUTE_REVEALED` (one per wheel), `ANTIHERO_PATH_CHOSEN` and `CHARACTER_REVEALED`.
  - Sequence numbers are gap-free per session, assigned under the existing session row lock.
  - A unique `(session, dedupeKey)` makes every fact idempotent.
  - Payloads hold game facts only: no IP, token, cookie or user agent.
  - Spin start and stop are client animations the server never sees, so they are not recorded. A reveal is the authoritative "spin completed".
- **Replay before render.** `replayEvents` rebuilds the character from the log alone. It checks order (v2), value ranges, trait tiers, the Antihero choice, score, rarity and the rules hash, then compares the result with the stored row. A reel is made only when both agree.
  - Characters completed before Phase 12 have no log and get no reel. Synthesising a log for them would invent history.
- **Reactions.** Per-wheel captions reuse the live roulette catalogue. A new deterministic engine (`src/config/reel-reactions.ts`, `src/lib/reels/reactions.ts`) picks:
  - the hook, which is never a spoiler;
  - up to two verdict lines from different categories.

  Rules have priority, triggers, thresholds and templates. Templates used by the last 20 reels are skipped while alternatives exist. An optional `CommentaryProvider` (none configured) is limited to a 3 s timeout, 90 characters and one line, with no links, mentions or hashtags. On any failure the template line is kept.

- **Frozen script.** The render job stores the complete composition input (`ReelScript`) built at request time. Re-renders are identical, and a later rules or catalogue change can't alter an existing job.
- **Composition.** `ReelFrame` is a pure function of the script and frame number: 1080×1920, 30 fps, about 42 s (standard) or 31 s (quick), with Instagram's safe areas respected. Remotion (`remotion/`) only passes in the frame, loads the site's OFL fonts and places the generated sound effects.
- **Jobs.** `ReelRender` is unique per (character, template version).
  - **Worker:** a separate process (`npm run reel:worker`). It claims a job with a row lock and `SKIP LOCKED` under a 10-minute lease.
  - **Retries:** failures retry with backoff (1, 5, 15 min) up to 3 attempts, then stay `FAILED` until an admin retries.
  - **Fencing:** completion is fenced by the attempt number, so a worker that lost its lease or was cancelled can't record a result, and its upload is deleted.
  - **Independence:** the website never waits on rendering.
- **Storage.** Vercel Blob (`REEL_STORAGE=blob`), public objects at unguessable random paths, because Instagram fetches by URL (Phase 13). The videos show only already-public characters.
  - Private Blob with presigned URLs was considered. It depends on OIDC delegation tokens and can't be verified without credentials; it can be revisited.
  - Local disk storage (`.reels/`) is available for development, and those files are served only through the admin-only route.
- **Eligibility:** a render is publishable only if it succeeded, the character is visible, and the video is within Instagram's limits (3 s – 15 min, ≤ 300 MB; verified 2026-10-10 from Meta's `ig-user/media` reference). Hiding a character cancels its pending renders and revokes eligibility.
- **Retention:**
  - unpublished videos are deleted 30 days after rendering;
  - videos of hidden characters are deleted at the next daily run;
  - failed and cancelled jobs are deleted after 30 days, expired rows after 180.

  A storage error leaves the row for the next run.

- **Dependencies:** `remotion`, `@remotion/bundler`, `@remotion/renderer` and `@remotion/google-fonts`, pinned to 4.0.534 (the Remotion Free License: individuals and companies of up to 3 people). Also `@vercel/blob` (Apache-2.0). None is imported by the website's functions (checked in the build traces).

---

## ADR-032: Reel selection and Instagram publishing (Phase 13)

**Date:** 2026-10-10
**Status:** Accepted (implementation). **Not connected to Instagram:** no Meta app, account or token exists yet. Every Instagram call is tested against a scripted fake only.

**Decisions:**

- **Independent module.** Selection runs from a daily cron (`/api/cron/reels`). Publishing steps run in the render worker, with an optional `/api/cron/publish`. Neither runs inside a visitor's request.
- **Official API only.** The integration uses the Instagram API with Instagram Login on `graph.instagram.com` (v25.0, configurable). Flow: create a `REELS` container from the public Blob URL, poll `status_code` at most once a minute, then `media_publish`. Verified against Meta's documentation on 2026-10-10.
  - **Permissions:** `instagram_business_basic` and `instagram_business_content_publish` only.
  - **Token:** a long-lived token in server environment variables only (`INSTAGRAM_ACCESS_TOKEN`), sent in the `Authorization` header and never in URLs, logs or responses.
  - **Out of scope:** no scraping, browser automation or private APIs.
- **Modes:** `MANUAL` (download only), `APPROVAL_REQUIRED` (the default) and `AUTO_PUBLISH`.
  - **Switching on auto-publish needs all of:** the typed phrase "enable automatic publishing"; `INSTAGRAM_PUBLISHING_ENABLED=true`; a successful credential check; at least one reel already published and confirmed through approval mode; and publishing not paused.
  - **Switching it off** (or to `MANUAL`, or pausing) needs nothing and takes effect at the next step.
  - **Environment gate:** with `INSTAGRAM_PUBLISHING_ENABLED` unset, no publishing call is ever made.
- **States.** `PENDING_REVIEW → APPROVED → UPLOAD_PENDING → PROCESSING → PUBLISHED`, with `REJECTED`, `FAILED` and `CANCELLED` as end states.
  - **Retries:** an admin can retry `FAILED`; container errors, expiries and processing timeouts (10 min) create a new container, up to 3 attempts.
  - **Generated and rendered states:** these live on the render job (Phase 12).
  - **Conditional changes:** every state change depends on the expected state and the step's lease, and is committed before the Instagram call it leads to.
- **No duplicates:**
  - one publication per video (unique `renderId`);
  - at most one active-or-published publication per character (partial unique index);
  - selection never re-proposes a character with any publication, including rejected ones;
  - concurrent publisher steps are serialised by `SKIP LOCKED` leases.
- **Accurate status.** `PUBLISHED` is recorded only from Instagram's publish response, or from the container's own `PUBLISHED` status when that response was lost. A lost response leaves the publication in `PROCESSING`; the next poll reads the container (which can publish only once). An admin can't cancel while the publisher holds the lease. If a publish succeeds after a lost lease, it's still recorded as published.
- **Errors:**

  | Error                         | Effect                                      |
  | ----------------------------- | ------------------------------------------- |
  | `auth` (190) and `permission` | Pause all publishing until an admin resumes |
  | `rate_limit`                  | Wait 1 h, or 6 h for the daily limit        |
  | `not_ready`                   | Poll again                                  |
  | `container`                   | New container                               |
  | `media`                       | Fail                                        |
  | `transient`                   | Back off                                    |

- **Selection.** A deterministic score (0–100) with reasons. It counts rarity, unusual-combination reactions, legendary or rare companions and powers, a specific (not fallback) verdict, the Antihero choice, extreme stats and good length, minus 15 for a reel similar to one from the past week.
  - Only reels at or above the threshold (default 40) are queued, up to 3 × the daily limit.
  - The daily limit defaults to 1 per rolling 24 h; the maximum is 25, against Instagram's 100.
  - Auto-render of the best new characters is off by default.
- **Content policy:**
  - Only the operator's account.
  - Videos and captions show only generated characters: no visitor input, identity or session data.
  - Hidden characters' publications are cancelled, and an in-flight upload is cancelled before it publishes.
  - The draft terms disclose that characters may be featured (flagged for counsel).
- **Audit.** Every admin action is audited, along with every system transition that matters (queued, auto-approved, published, failed, cancelled, paused).
- **Not implemented:** automatic token refresh. Long-lived tokens last 60 days; rotation is manual (runbook), and an expired token pauses publishing safely.

---

## ADR-033: Admin reel dashboard and configurable reaction thresholds (Phase 14)

**Date:** 2026-10-10
**Status:** Accepted (implementation). Browser checks are pending (owner restriction); verified with jsdom component tests, integration tests and an HTTP smoke test of a production build.

**Decisions:**

- **Pages.** `/admin/reels` and `/admin/reels/{id}`, server-rendered after `requireAdmin()` (and behind the admin middleware).
  - **Data:** read models (`src/lib/admin/reels-dashboard.ts`) return plain data with no session ids, tokens, IPs or raw event payloads. Render events appear only as type, time and a short reason.
  - **Actions:** every action is a button calling the existing admin APIs (same-origin JSON, signed-in admin, audited). Nothing in the UI writes to the database directly.
- **Contents:**
  - publishing status, with the reason it is or isn't active;
  - credential check, and pause/resume;
  - the review queue: video preview, download, caption, score reasons, reaction text, approve/reject/cancel;
  - the render queue and failures: attempts, last error, retry/cancel;
  - rendered videos: send to review;
  - publication history: permalink, last error, retry;
  - interesting characters: pre-render score, make reel;
  - recent sessions, without visitor identifiers;
  - settings: mode with typed confirmation, daily limit, threshold, auto-render, reaction thresholds and template version.
- **Reaction thresholds** can be overridden in `PublishingSettings.reactionThresholds` (migration `20261017000000_reaction_thresholds`, one nullable column).
  - Validation: integers in range, with weak < strong and low < high.
  - Effect: overrides apply to reels requested afterwards; frozen scripts don't change. A stored value that fails validation falls back to the defaults.
- **Download:** `GET /api/admin/reels/{id}/video?download=1` returns `Content-Disposition: attachment` for local files. For Blob it redirects to `?download=1`.
- **Publishing needs a public video.** Selection, manual queueing and approval refuse videos that don't have a public `https://` URL, with an explicit message. A video on local disk can be downloaded but never sent to review. The publisher keeps its own check as a backstop.

---

## ADR-034: Reel pipeline safeguards and end-to-end tests (Phase 15)

**Date:** 2026-10-10
**Status:** Accepted (implementation).

**Decisions:**

- **Media validation before storage.** `src/lib/reels/media.ts` reads the MP4 box structure; it uses no FFmpeg and has no dependency. Before a rendered file may be stored, it requires:
  - `ftyp` first, and `moov` before `mdat` (fast start);
  - an H.264 or HEVC video track at 1080×1920;
  - an AAC audio track;
  - a duration of 3 s to 15 min and a size of at most 300 MB.

  A failing file is a failed render (`invalid_media: …`). It is never uploaded and never publishable. The stored duration comes from the file, not from the renderer's claim.

- **Production asset checklist.** `src/config/asset-manifest.ts` lists every file under `remotion/public/` and every Google Font the composition imports, with licence, source, approval and SHA-256.
  - `checkAssets` / `npm run assets:check` rejects anything unlisted, unapproved, changed or missing.
  - The render worker runs it at start and exits on failure.
- **Leaving automatic publishing:** reels that auto-publish approved (no admin) and that haven't started uploading return to review (`APPROVED → PENDING_REVIEW`, audited). An upload already in progress continues; **pause** stops everything at once.
- **Pet reaction:** the "pet carries the team" rule now triggers for a rare or legendary companion with weak stats (brief scenario 3).
- **Test strategy:** the 14 brief scenarios run through the real pipeline in `tests/integration/reel-pipeline.test.ts`. Only the external edges are substituted:
  - headless Chrome is replaced by a renderer that renders the real `ReelFrame` at key frames and writes a synthetic MP4 box structure;
  - Vercel Blob is replaced by a recording store;
  - Instagram is replaced by a scripted fake.

  No test contacts Meta or claims an upload.

---

## ADR-035: First-party, cookieless owner analytics (2026-10-11)

**Status:** Accepted (implementation); **off by default** (`ANALYTICS_ENABLED`). The disclosure needs your and counsel's approval before it is enabled. Details: `docs/ANALYTICS.md`.

**Decisions:**

- **First-party in-app analytics, not Cloudflare Web Analytics.** It needs no account or second vendor, and it can attribute spins and completions to channels using the server's own records.
- **Aggregate only.** `AnalyticsDaily` holds (UTC day, dimension, key) counters. There is no event-level page-view log and no identifier, cookie, storage, IP, user agent or fingerprint, so there is no unique-visitor metric. "Visits" are entries (the first page of a page load arriving from outside), labelled as estimates.
- **Game metrics from authoritative records:** spin starts from `GenerationSession`, completions from `Character.completedAt`. Nothing is double counted.
- **Channel attribution.** The landing referrer domain and UTM tags are kept in browser memory, sent with session start, sanitised, and stored on the session (`source`, `medium`, `campaign`, `country`). Visits use the same rule via a `source` counter, so channels line up.
- **Country** comes only from a platform header (`x-vercel-ip-country` on Vercel) or one the operator explicitly configures. Otherwise it is "unknown".
- **Protections:**
  - same-origin with an Origin header;
  - Do Not Track / GPC honoured;
  - bots excluded;
  - 2 KB body limit and strict schema;
  - 120 per minute per keyed IP hash;
  - 200 distinct keys per open-ended dimension per day;
  - always `204`, and errors never surface.
- **Retention:** 400 days by default. Counters are deleted and session attribution cleared by the daily cron.
- **Access:** server-rendered admin page behind middleware and `requireAdmin()`. No API exposes the report (enforced by a test).

## ADR-036: Player display names (2026-10-12)

- **Decision (owner):** players must choose a display name before their first spin. It is public: shown as "Spun by …" on the character page, on leaderboards and in the admin list. Character names stay generated.
- **Validation (server, `src/lib/players/display-name.ts`):**
  - NFKC-normalised, trimmed, with single spaces;
  - 2–24 characters: letters (any script), digits, spaces and `. _ ' -`, starting and ending with a letter or digit;
  - a short blocklist of abuse terms (English and Hindi, look-alike digits folded) plus reserved names such as admin or SpinDestiny.
  - The client runs the same check for instant feedback; the API rejects anything else with `400`.
- **Storage:**
  - `Character.playerName` (nullable; additive migration `20261019000000_player_name`; CHECK on length and trimming). It is fixed at creation, and older characters have none.
  - The last name used is kept in local storage (`sd-player-name`, disclosed in the cookie policy) for convenience only.
- **API:**
  - `POST /api/sessions` now requires `{"playerName": string}` (it previously took no body).
  - `playerName` is added to the public character and leaderboard entries (additive).
  - Reels and share images don't include it.
- **Moderation:** admins can search by player name and hide a character, which hides its name too.
- **Privacy:** the privacy policy, terms, cookie inventory and data map are updated. Players are told to use a nickname.

## ADR-037: Grimoire design system (2026-10-12)

Owner-directed redesign: a premium dark-fantasy look, near-black surfaces, warm ivory type and restrained lime. Phase one covers the design tokens plus the Home, Spin and Leaderboards layouts. The other pages pick up the tokens and await layout review.

- **Colour:**
  - Surfaces: soot `#0c0b09`, char `#15130f` and `#1e1b16`, with smoked-bronze rules.
  - Ink: ivory `#efe7d6`, plus muted and faint tones; all reach at least 4.5:1 on every surface.
  - Lime `#c4e05a` is the only accent: the primary action, focus, the wheel pointer and the active tab.
  - Heroes are argent, villains ember; gold stays reserved for rarity.
- **Type:** IM Fell English for display (one weight, `font-synthesis: none`), Atkinson Hyperlegible for body text.
- **Form:**
  - 4–6px radii; hairline rules instead of floating cards; no glow gradients, glassmorphism or drop shadows.
  - The leaderboard is a ledger, the featured characters a podium, and the decorative wheel an engraved astrolabe.
- **Unchanged:** game mechanics, odds (40/40/20), scoring, API contracts (apart from the additive `playerName`, ADR-036) and the reel video template, which is versioned separately.
