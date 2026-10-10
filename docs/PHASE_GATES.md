# SpinDestiny — Phase Gates

> Each phase must meet its acceptance criteria before the next phase begins.

## Phase 0 — Bootstrap

**Acceptance criteria:**

- [ ] Git repository initialized with `main` branch
- [ ] `npm run dev` starts cleanly against Docker Postgres
- [ ] `npm run lint` passes with zero errors
- [ ] `npm run typecheck` passes with zero errors
- [ ] `npm run build` succeeds
- [ ] `GET /api/health` returns `{ status: "ok" }` with HTTP 200
- [ ] All doc stubs created
- [ ] CI workflow committed

## Phase 1 — Design system and routes

- [x] All routes return 200 with substantive content
- [x] No horizontal overflow at 320/375/390/768/1024/1440px
- [x] No console errors (automated on production build; checked manually on `next dev`)
- [x] axe-core: zero critical violations on all routes (also zero serious)
- [x] Lighthouse SEO ≥ 90 on landing page (100)

Evidence: `docs/TEST_REPORT.md`, Phase 1. Awaiting owner approval.

## Phase 2 — Generation engine

- [x] All unit tests pass, including every boundary case in `TEST_STRATEGY.md`
- [x] 100% of generated characters within attribute bounds
- [x] `generateCharacter()` is a pure function (no HTTP/DB)
- [x] Exact tier probabilities computed from config match `GAME_RULES.md`
- [x] Rules config validated by schema; v1 rules hash locked by snapshot
- [x] Migration runs on fresh database; CHECK constraints verified
- [x] Partial leaderboard indexes verified in `pg_indexes`; `migrate diff --exit-code` (with `--config`) reports no drift; generated client works against the migrated DB
- [x] Name lists pass duplicate, cross-list, format and 42-character checks

Evidence: `docs/TEST_REPORT.md`, Phase 2. Awaiting owner approval.

## Phase 3 — Generation API and sessions

- [x] Integration tests pass (idempotency, duplicate requests)
- [x] Concurrent duplicate requests → exactly one character in DB
- [x] Browser refresh mid-spin returns same character (resume)
- [x] Unfinished, abandoned and expired characters never public
- [x] Client-supplied score/attributes/rarity rejected
- [x] Rate limits enforced with 429 + Retry-After
- [x] Leaderboard queries follow the ADR-021 ordering contract (no `COLLATE` override; expanded keyset predicate) and pass the hostile-collation integration test

Evidence: `docs/TEST_REPORT.md`, Phase 3. Awaiting owner approval.

## Phase 4 — Wheel UI and animations

- [x] Animation resolves to server-committed result
- [x] Double-click does not create two characters
- [x] Reduced-motion: no spinning animation fires
- [x] Character card consistent after refresh
- [x] Full flow completable by keyboard only
- [x] Cookie policy and privacy pages describe the `sd_session` cookie before the UI calls the API
- [x] Client generates the Idempotency-Key with `crypto.randomUUID()` per new session and keeps it in memory only (docs/API.md)

Evidence: `docs/TEST_REPORT.md`, Phase 4. Not verified: shared links resolve (needs the Phase 5 character page). Awaiting owner approval.

## Phase 5 — Leaderboards and sharing

- [x] Loading states for the data-fetching routes: `/characters/[id]/loading.tsx`; leaderboards stream their rows behind a cursor-keyed `<Suspense>` skeleton instead of a route-level `loading.tsx`, which made Firefox drop "Next page" clicks (measured; ADR-025). The root-level `loading.tsx` stays removed (Phase 4)
- [x] `/characters/[id]` renders completed, visible characters from the database; the Phase 4 share link opens the same character in a fresh browser (e2e)
- [x] Leaderboard query uses DB index (EXPLAIN ANALYZE on 50,000 rows: partial indexes for page queries; rank counts O(rank), see ADR-025)
- [x] OG preview correct on character pages (title, description, canonical, `og:url`, `twitter:card`, generated 1200×630 PNG)
- [x] 404 for non-existent character IDs (real HTTP 404 for unknown, malformed, unfinished and hidden ids; page, API and OG image)
- [x] Paginated leaderboard does not load all records (25 per page, keyset cursor)

Evidence: `docs/TEST_REPORT.md`, Phase 5. Not verified: WebKit, real devices, screen readers, CI on GitHub Actions. Awaiting owner approval.

## Phase 6 — Admin

- [ ] Unauthenticated `/admin` → redirect to `/admin/login`
- [ ] Every admin mutation records AuditEvent
- [ ] Playwright E2E: login → moderate → verify leaderboard

## Phase 7 — Privacy, consent, legal, UPI

- [ ] Donation hidden when env vars absent
- [ ] Non-essential scripts absent when consent rejected
- [ ] All legal pages return 200 with real content
- [ ] Contact form XSS prevention verified

## Phase 8 — Accessibility, security, performance

- [ ] `npm audit` zero high/critical vulnerabilities
- [ ] Lighthouse: Performance ≥ 90, Accessibility ≥ 90, Best Practices ≥ 90, SEO ≥ 90
- [ ] No PII in server logs or public API responses

## Phase 9 — Advertising adapter

- [ ] With `NEXT_PUBLIC_ADS_ENABLED=false`: zero ad scripts loaded
- [ ] Game completes normally without ad scripts

## Phase 10 — Full test suite + production build

- [ ] All unit tests pass (actual run output documented)
- [ ] All E2E scenarios pass on production build
- [ ] Zero TypeScript errors
- [ ] Zero ESLint errors

## Phase 11 — Deployment and launch review

- [ ] Fresh checkout → local dev works with documented steps
- [ ] Launch checklist honestly assessed with blockers labeled
