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

## Phase 4 Amendment A — Automated roulette (approved 2026-10-10, Option A; implemented)

Plan: `IMPLEMENTATION_PLAN.md`, Phase 4 Amendment A. Decisions: ADR-026. Evidence: `TEST_REPORT.md`, Phase 4 Amendment A; report `docs/phase-reports/PHASE_04A_AUTOMATED_ROULETTE.md`. To be done before Phase 6.

**Approval gate:** [x] Owner approved the amendment on 2026-10-10 with **Option A** (rules v2 in season 1, an explicit exception to the `GAME_RULES.md` season clause). The leaderboard policy was already confirmed.

Acceptance criteria. Server and logic items are verified by unit and integration tests. Items marked "manual" are covered by jsdom component tests but still need Geetesh's browser check; browser e2e was not run.

- [x] One click on "Spin Your Destiny" starts the session and reveals all wheels automatically; no click is needed between results (component tests; manual browser check pending)
- [x] Only one active sequence per session (repeat clicks, retries and a second tab create no new outcomes) (component and integration tests)
- [x] Reveal order: the six stats, then the four traits, then alignment, which is always last; enforced by the server (409 `out_of_order`)
- [x] Every animation lands on the value already stored; an interrupted or failed animation changes nothing; refresh or resume shows only stored results, consistently (component tests; manual pending)
- [x] Rules v2: alignment Hero 40 / Villain 40 / Antihero 20, using the existing secure randomness; exact and statistical tests; stats, traits, bonuses, score and rarity identical to v1; v1 config and hash unchanged; existing characters' results, score, rarity and rank unchanged; unfinished sessions finish under their original rules version
- [x] Season handled as the owner chose (Option A: season 1), with tests for the chosen behaviour
- [x] Antihero: the sequence stops for Save Mankind or Destroy Mankind; the choice is persisted server-side, idempotent and first-wins (different path: 409 `choice_locked`), kept across refresh and resume, and permanent; never rerolls or rescores
- [x] An Antihero character is not completed, public or ranked until its path is chosen
- [x] Antiheroes appear on "All characters" only; no change to order, tie-breaks, pagination or existing characters
- [x] The path is shown on the completed card, the public page and its metadata or OG image; it never changes stats, score, rarity or rank (unit tests; manual pending for the rendered OG image)
- [x] Every stat value, trait option, alignment and path has a valid reaction; fallbacks are tested; no repeat within a sequence; reactions never affect generation or ranking
- [ ] Casino and cinematic sound styles plus mute; sound is optional, and blocked or failed audio never stops the sequence; no audio files (Web Audio synthesis). **Logic tested against a fake AudioContext; how it actually sounds needs the manual browser check**
- [ ] Reduced motion: no spinning, same order, results, reactions and controls. **Component-tested; manual browser check pending**
- [ ] Pause/Resume and "Skip to the end"; full keyboard use; every result, reaction and the final character announced in the live region; meaning never conveyed by colour, motion or sound alone. **Component-tested; keyboard and screen-reader behaviour need the manual browser check**
- [x] Sharing, public pages and leaderboards keep working (existing integration and unit tests green)
- [x] Format, lint, typecheck, unit, integration and production build pass. Browser e2e (`spin.spec.ts`, `public.spec.ts`, `interaction.spec.ts`) was updated to the new flow but **not run**

## Phase 5 — Leaderboards and sharing

- [x] Loading states for the data-fetching routes: `/characters/[id]/loading.tsx`; leaderboards stream their rows behind a cursor-keyed `<Suspense>` skeleton instead of a route-level `loading.tsx`, which made Firefox drop "Next page" clicks (measured; ADR-025). The root-level `loading.tsx` stays removed (Phase 4)
- [x] `/characters/[id]` renders completed, visible characters from the database; the Phase 4 share link opens the same character in a fresh browser (e2e)
- [x] Leaderboard query uses DB index (EXPLAIN ANALYZE on 50,000 rows: partial indexes for page queries; rank counts O(rank), see ADR-025)
- [x] OG preview correct on character pages (title, description, canonical, `og:url`, `twitter:card`, generated 1200×630 PNG)
- [x] 404 for non-existent character IDs (real HTTP 404 for unknown, malformed, unfinished and hidden ids; page, API and OG image)
- [x] Paginated leaderboard does not load all records (25 per page, keyset cursor)

Evidence: `docs/TEST_REPORT.md`, Phase 5. Not verified: WebKit, real devices, screen readers, CI on GitHub Actions. Awaiting owner approval.

## Phase 6 — Admin

Implemented 2026-10-10 (uncommitted). Report: `docs/phase-reports/PHASE_06_ADMIN.md`. Decision: ADR-027 (first-party admin sessions).

- [x] Unauthenticated `/admin` → redirect to `/admin/login` (HTTP check of the production build: 307 for `/admin`, `/admin/characters`, `/admin/reports`, `/admin/audit`; admin API 401; every page also validates the session in the database)
- [x] Every admin mutation records AuditEvent (integration: hide, unhide, dismiss, sign-in, sign-out and failed sign-in are audited in the same transaction; the table is insert-only via a trigger)
- [ ] Playwright E2E: login → moderate → verify leaderboard. **Written (`tests/e2e/admin.spec.ts`), not run** (browser restriction). The same flow is verified at the API level by the integration tests; pending manual or authorised browser run

## Phase 7 — Privacy, consent, legal, UPI

Implemented 2026-10-10 (uncommitted). Report: `docs/phase-reports/PHASE_07_PRIVACY_LEGAL_UPI.md`. Decision: ADR-028. Policies are drafts pending legal review; operator details are launch blockers until configured.

- [x] Donation hidden when env vars absent (unit: absent, partial, invalid, blank or markup values all disable it; `/spin` HTTP check without config: no section; no donation API route exists)
- [x] Non-essential scripts absent when consent rejected (unit: `ConsentGate` renders no script while unknown, rejected or outdated; withdrawal removes the slot and reloads the page; no optional category is active today, so no banner and no external scripts: HTTP check)
- [x] All legal pages return 200 with real content (HTTP check of the production build: privacy, terms, cookie, refunds, contact, about, accessibility, privacy choices; content describes the implemented app; missing operator details are marked, never invented)
- [x] Contact form XSS prevention verified (unit and integration: plain-text email only, markup kept literal, server messages rendered as text, CR/LF header injection rejected, strict schema, honeypot, rate limit)

## Phase 8 — Accessibility, security, performance

Implemented 2026-10-10 (uncommitted). Report: `docs/phase-reports/PHASE_08_SECURITY_ACCESSIBILITY_PERFORMANCE.md`. Decision: ADR-029.

- [ ] `npm audit` zero high/critical vulnerabilities. **Not met:** production dependencies show 0 (`npm audit --omit=dev`). The full audit has 5 high in the dev-only ESLint chain (`braces` ≤ 3.0.3, no patched release). Needs owner risk acceptance or an upstream fix
- [ ] Lighthouse: Performance ≥ 90, Accessibility ≥ 90, Best Practices ≥ 90, SEO ≥ 90. **NOT VERIFIED:** Lighthouse needs a browser (owner restriction). Pending manual run. Automated axe (jsdom) finds no WCAG A/AA violations on 16 pages and components; first-load JS is 103–128 kB
- [x] No PII in server logs or public API responses (redacting logger plus enforcement test; public API field allow-lists in integration tests)

## Phase 9 — Advertising adapter

Implemented 2026-10-10 (uncommitted). Report: `docs/phase-reports/PHASE_09_ADVERTISING.md`. ADR-030.

- [x] With `NEXT_PUBLIC_ADS_ENABLED=false`: zero ad scripts loaded (unit: disabled or incomplete config renders nothing and loads no script; consent unknown or rejected also renders nothing; HTTP check of the production build in Phase 10: no external scripts)
- [x] Game completes normally without ad scripts (component: a full one-click run with ads disabled completes, with no ad slot or script; a timed-out or failed ad collapses once without retries)

## Phase 10 — Full test suite + production build

Verified 2026-10-10 (uncommitted). Report: `docs/phase-reports/PHASE_10_TESTS_AND_BUILD.md`.

- [x] All unit tests pass (actual run output documented): 518/518 in 40 files; integration 144/144 in 7 files
- [ ] All E2E scenarios pass on production build. **NOT VERIFIED:** Playwright is prohibited for now (owner restriction). All 12 brief scenarios are written (`tests/e2e/*.spec.ts`, including the new `consent.spec.ts` and `admin.spec.ts`). A non-browser HTTP smoke test of the production build passed (16 routes, a full v2 character journey incl. Antihero, page, OG and leaderboard)
- [x] Zero TypeScript errors (fresh copy: app and tests exit 0)
- [x] Zero ESLint errors (0 problems)

## Phase 11 — Deployment and launch review

Completed 2026-10-10 (uncommitted). Report: `docs/phase-reports/PHASE_11_DEPLOYMENT_LAUNCH.md`. Nothing deployed.

- [x] Fresh checkout → local dev works with documented steps (verified from a fresh copy: `npm ci` (now generates the Prisma client via `postinstall`), migrate, seed, `npm run dev`, five pages 200, a v2 session created; a throwaway DB stood in for the local one)
- [x] Launch checklist honestly assessed with blockers labelled (`docs/LAUNCH_CHECKLIST.md`: DONE (local) / OPEN / BLOCKED per item)

## Phase 12 — Spin events, reaction engine and reel rendering

Implemented 2026-10-10 (uncommitted). Report: `docs/phase-reports/PHASE_12_REEL_GENERATION.md`. ADR-031. Migration `20261015000000_spin_events_reel_renders`.

- [x] The same event sequence can recreate the same character facts (unit: 40 seeds and every alignment; integration: logs written through the real API, for normal, skipped and Antihero runs, replay to the stored row)
- [x] Event order is preserved (gap-free sequence per session under the row lock; strict v2 reveal order enforced in replay; concurrent and repeated reveals add no duplicates)
- [x] Failed renders can be retried safely (automatic backoff up to 3 attempts, then an audited admin retry; fenced completion; lease takeover after a crash)
- [x] Duplicate render requests do not create uncontrolled duplicate jobs (unique per character and template version; concurrent requests return one job)
- [x] The website continues working if the renderer is unavailable (separate worker; a broken renderer leaves jobs queued or failed while sessions complete normally; no Remotion code in website functions)
- [x] Every video uses the correct character data (script built only from a verified replay that matches the stored row; component tests check the frames against it). **Rendered MP4 output NOT VERIFIED:** rendering needs headless Chrome (owner's browser restriction)
- [x] Assets and audio have documented usage rights (`ASSET_LICENSES.md`: generated sound effects, the site's OFL fonts, original crest artwork, Remotion licence)

## Phase 13 — Automated reel selection and publishing

Implemented 2026-10-10 (uncommitted). Report: `docs/phase-reports/PHASE_13_PUBLISHING.md`. ADR-032. Migration `20261016000000_publishing`. **Instagram not connected:** all criteria are verified against a scripted fake of the official API; a real publication is BLOCKED on Meta credentials.

- [x] A render failure does not trigger a publishing request (integration: failed render → nothing queued, manual queueing refused, zero Instagram calls)
- [x] A duplicate job does not produce duplicate publication (3 concurrent selections → 1 publication; 5 concurrent publisher steps → 1 container, 1 publish; a second video of the same character refused, also by the partial unique index)
- [x] Invalid credentials fail safely (auth error → publishing paused, the publication stays unpublished with the error recorded, no further calls; credential check failure and account mismatch clear verification)
- [x] Processing delays are handled without premature publishing (publish only after `FINISHED`; polled once a minute; timeout → new container; 3 attempts → FAILED)
- [x] Publication status is recorded accurately (media id and permalink from the API; a lost publish response is resolved from the container's status without a second publish)
- [x] Auto-publishing cannot be enabled accidentally (refused without the typed phrase, the environment switch, verified credentials and one verified publication; switching off is immediate)
- [x] Manual mode remains usable without any Instagram integration (no queueing or API calls; videos stay downloadable; approval mode without credentials reviews but sends nothing)

## Phase 14 — Admin dashboard and content operations

Implemented 2026-10-10 (uncommitted). Report: `docs/phase-reports/PHASE_14_ADMIN_REEL_DASHBOARD.md`. ADR-033. Migration `20261017000000_reaction_thresholds`.

- [x] An administrator can inspect a generated video, approve or reject it, retry a failed render and review publication status without manipulating the database manually. Verified by:
  - an integration journey entirely through the admin API and read models (make reel → failed render diagnosed and retried → preview, reaction text, download → queue → approve or reject → published with permalink in the history), all audited;
  - component tests of every control;
  - an HTTP smoke test of the production build (pages 200 for an admin, 307 to sign-in otherwise).

  **Real-browser use NOT VERIFIED** (owner restriction): video playback, layout and keyboard use are manual checks.

## Phase 15 — End-to-end automation testing (reel pipeline)

Run 2026-10-10 (uncommitted). Report: `docs/phase-reports/PHASE_15_PIPELINE_TESTING.md`. ADR-034. All 14 scenarios pass in `tests/integration/reel-pipeline.test.ts` with synthetic fixtures and a mocked Instagram. **No real render or upload was performed.**

- [x] 1. Weak stats produce a suitable sarcastic reaction
- [x] 2. High stats produce a suitable praising reaction
- [x] 3. A rare pet combined with weak stats triggers a contextual reaction
- [x] 4. The final video matches the authoritative character data (frames of the real composition checked against the DB row; actual MP4 pixels NOT VERIFIED)
- [x] 5. A renderer outage does not break gameplay
- [x] 6. Duplicate events do not generate duplicate reels
- [x] 7. Invalid media is rejected before publishing
- [x] 8. An upload processing delay is handled correctly
- [x] 9. Invalid credentials do not cause a false success message
- [x] 10. A duplicate publishing request does not republish content
- [x] 11. Approval-required mode blocks unapproved videos
- [x] 12. Disabling automatic publishing prevents new automatic publication attempts
- [x] 13. Private visitor data never appears in published videos
- [x] 14. Unlicensed or unapproved media assets are rejected by the production asset checklist
