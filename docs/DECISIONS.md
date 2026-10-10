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
