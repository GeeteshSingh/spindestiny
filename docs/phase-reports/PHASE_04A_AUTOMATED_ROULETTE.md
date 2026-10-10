# Phase 4 Amendment A — Automated Roulette, Antihero and Rules v2

> Report created 2026-10-10. History: see "Report history" at the end. All changes
> described here are **uncommitted** in the working tree (base commit `da81604`).

## 1. Phase summary

| Item                  | Detail                                                                                                                                                                                                                      |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phase                 | 4, Amendment A (an amendment to Phase 4 "Wheel UI + animations"; no new phase number)                                                                                                                                       |
| Objective             | One-click automated roulette with contextual reactions, sound, the Antihero alignment and its Save/Destroy choice                                                                                                           |
| Scope                 | See `docs/IMPLEMENTATION_PLAN.md`, "Phase 4 Amendment A"; decisions in ADR-026                                                                                                                                              |
| Approval              | Plan approved by Geetesh on 2026-10-10 with **Option A**: rules v2 in season 1, an explicit exception to the `GAME_RULES.md` season clause                                                                                  |
| Status                | Implemented; core flow manually confirmed by Geetesh; sound/pacing refinement implemented and **awaiting manual re-test**; not committed                                                                                    |
| Dependencies          | Phases 2–5 (rules engine, session API, spin UI, public pages)                                                                                                                                                               |
| Assumptions (ADR-026) | The Antihero choice is permanent once confirmed. After a refresh, one click on **Continue** resumes (browsers need a gesture for sound). Sound preferences are stored in `localStorage` and disclosed in the cookie policy. |

Excluded:

- Visual redesign
- Reactions on public pages
- AI commentary, event recording, reels/Instagram
- Any monetization
- Any change to stats, bands, traits, bonuses, score, rarity, leaderboard order or season

## 2. Acceptance criteria (from `docs/PHASE_GATES.md`)

"Automated" means non-browser tests: unit and jsdom component tests (Vitest) and integration tests against real PostgreSQL. "Manual" means Geetesh's own browser testing. No browser automation was run.

| #   | Criterion                                                                                                           | Status                                                                                 | Evidence                                                                                                                                                                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | One click starts the session and reveals all wheels automatically                                                   | **PASS**                                                                               | Component test "one click reveals all 11 in order…"; manual: Geetesh reported the core flow works (2026-10-10)                                                                                                                           |
| 2   | Only one active sequence per session                                                                                | **PASS** (automated)                                                                   | Component: one session and 11 unique reveals for a double click. Integration: concurrent reveals return the same stored values; 20 concurrent choices record one                                                                         |
| 3   | Order: 6 stats, 4 traits, alignment last; server-enforced                                                           | **PASS**                                                                               | Integration `reveal order (v2)`: 409 `out_of_order` with nothing changed; the reducer test pins `REVEAL_ORDER` to the server's `revealOrder()`                                                                                           |
| 4   | Animation lands on the stored value; interruptions change nothing; resume consistent                                | **PASS** (automated); manual visual check pending                                      | Component: each reel's last frame equals the server value; resume shows the stored results and waits for Continue; Skip mid-spin finishes on the stored result                                                                           |
| 5   | Rules v2 at 40/40/20; everything else identical; v1 hash and data unchanged; unfinished v1 sessions finish under v1 | **PASS**                                                                               | `rules-v2.test.ts`: exact draw boundaries, chi-square on 200,000 draws, fingerprint and labels equal to v1 except alignment, v1 hash `562b54ee…3206`. Integration: a v1 session resumed on the v2 server finishes as v1 with the v1 hash |
| 6   | Season handled as chosen (Option A)                                                                                 | **PASS**                                                                               | Integration: new characters stamped season 1; no query or season change                                                                                                                                                                  |
| 7   | Antihero choice: persisted, idempotent, first-wins, survives resume, permanent                                      | **PASS**                                                                               | Integration "Antihero choice" (7 tests) incl. 20 concurrent mixed submissions; component: recorded once, still pending after a refresh                                                                                                   |
| 8   | Antihero not completed, public or ranked before the choice                                                          | **PASS**                                                                               | Integration: session open, `completedAt` null, public API 404, empty leaderboard; CHECK constraint `Character_antihero_completed_check`                                                                                                  |
| 9   | Antiheroes on "All characters" only; ordering unchanged                                                             | **PASS**                                                                               | Integration "leaderboards and public pages"; the Phase 5 ordering, pagination and collation tests still pass                                                                                                                             |
| 10  | Path shown on the card, public page and metadata/OG; never changes score or rank                                    | **PASS** (card, page text, metadata) / **NOT VERIFIED** (rendered OG image)            | Component: the card shows "Chose to destroy mankind"; integration: public API returns `antiheroPath`; integration: stats, score and rarity unchanged by the choice. The OG image has not been viewed                                     |
| 11  | Every result has a valid reaction; fallbacks; no repeats; presentation only                                         | **PASS**                                                                               | `reactions.test.ts`: every stat value 1–100 × 6 stats, every trait option, all alignments                                                                                                                                                |
| 12  | Casino and cinematic sound, mute, optional and never blocking                                                       | **PASS** (automated logic) / **NOT VERIFIED** (audible result after the refinement)    | `audio.test.ts`: routing through master and limiter, final reveal louder than ticks, peaks ≤ 1, mute stops scheduled voices, never throws. Geetesh reported the original sound was too quiet; the refinement is pending re-test          |
| 13  | Reduced motion                                                                                                      | **PASS** (automated) / **NOT VERIFIED** (manual)                                       | Component: no reel ever mounts with reduced motion; same order                                                                                                                                                                           |
| 14  | Pause/Resume, Skip, keyboard, live-region announcements, no colour-only meaning                                     | **PASS** (automated) / **NOT VERIFIED** (keyboard and screen reader in a real browser) | Component: Pause, Continue, Skip mid-spin, announcer texts, choice focus. The text label is always shown with alignment colours                                                                                                          |
| 15  | Sharing, public pages, leaderboards keep working                                                                    | **PASS** (automated)                                                                   | Integration 122/122 including all Phase 5 suites; unit public-page tests pass                                                                                                                                                            |
| 16  | Format, lint, typecheck, unit, integration and build pass; e2e updated but not run                                  | **PASS**; e2e **NOT VERIFIED**                                                         | See section 4                                                                                                                                                                                                                            |

## 3. Implementation details

### Features

- **Rules v2** (`src/lib/generation/rules-v2.ts`): a copy of v1 with only the alignment weights changed (4,000 / 4,000 / 2,000). `src/lib/generation/rules.ts` sets `CURRENT_RULES = v2` and resolves each character's rules from its stored `rulesVersion`.
- **Server:**
  - reveal order enforced for v2 sessions
  - an Antihero completes only after its choice
  - new endpoint `POST /api/sessions/current/antihero-path` (row lock, same-origin, rate limit, strict body)
  - "Skip" (`complete`) reveals the rest in order
- **Client:**
  - reducer extended with the sequence (running, paused, dwell between results) and the choice
  - the session hook drives the sequence
  - a roulette stage with a decelerating reel and wheel
  - read-only results board, Antihero choice panel, sound settings
- **Reactions** (`src/config/reactions.ts`, `src/lib/client/reactions.ts`): original catalogue with a deterministic selector.
- **Audio** (`src/lib/client/audio.ts`): Web Audio synthesis through a master gain and limiter, with casino and cinematic styles. No files.
- **Alignment display:** neutral Antihero badge and crest (crossed blades, existing palette); path line on the card, page, description and OG image; no side rank for Antiheroes.
- **Copy:** spin page, home, how it works, accessibility, cookie policy (`sd-sound` local-storage preference), wheel description.

### Architectural decisions

- ADR-026 (accepted with Option A).
- Order enforcement applies to v2 only, so unfinished v1 sessions keep their original behaviour.
- Skip is allowed mid-spin. The server serialises reveals and the client ignores late responses, so this is safe.
- One easing curve (`SPIN_EASING`) drives the CSS reel, the wheel rotation and the tick times, so the ticks land on the frames.

### Database

| Migration                           | Change                                                                                                                                                                                             |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `20261012000000_alignment_antihero` | Adds `ANTIHERO` to the `Alignment` enum. In its own migration, because a new enum value can't be used in the transaction that adds it                                                              |
| `20261012000100_antihero_path`      | Adds enum `AntiheroPath` (`SAVE`, `DESTROY`) and the nullable column `Character.antiheroPath`, plus the CHECK constraints `Character_antihero_path_check` and `Character_antihero_completed_check` |

There's no backfill, and existing rows are valid as they are. Prisma reports no drift: the migration test passes.

### API (additive, except the ordering rule)

- Reveals: 409 `out_of_order` for v2 sessions.
- Session view: `pendingChoice`.
- Public character: `antiheroPath`; `alignment` may be `antihero`.
- New choice endpoint: `choice_locked` / `choice_unavailable` → 409.

Documented in `docs/API.md`.

### Configuration and dependencies

No new dependencies, environment variables or audio assets.

### Security, privacy and integrity

- Every outcome is still generated and stored on the server before it is revealed; the client never submits results.
- The path choice is validated with a strict body, same-origin check and row lock, and enforced by CHECK constraints.
- No new personal data. The path is game content, and the sound preference stays in the browser.
- Client bundles were checked for server code and secrets (none).

### Files

New:

- `prisma/migrations/20261012000000_alignment_antihero/`, `prisma/migrations/20261012000100_antihero_path/`
- `src/app/api/sessions/current/antihero-path/route.ts`
- `src/components/spin/antihero-choice.tsx`, `roulette-stage.tsx`, `use-sound.ts`
- `src/config/reactions.ts`
- `src/lib/characters/alignment.ts`
- `src/lib/client/audio.ts`, `reactions.ts`
- `src/lib/generation/rules.ts`, `rules-v2.ts`
- `tests/integration/roulette.test.ts`
- `tests/unit/client/audio.test.ts`, `reactions.test.ts`
- `tests/unit/generation/rules-v2.test.ts`
- this report

Modified:

- `prisma/schema.prisma`
- Server: `src/lib/api/handlers.ts`; `src/lib/sessions/{service,view}.ts`; `src/lib/characters/{public-query,public-view}.ts`; `src/lib/leaderboard/query.ts`; `src/lib/server/public-data.ts`; `src/lib/generation/rules-schema.ts`
- Client logic: `src/lib/client/{spin-api,spin-state,reel,character-card-data}.ts`
- Spin components: `src/components/spin/{spin-experience,use-spin-session,reel,wheel-card,presentation}`
- Shared components: `src/components/character/{character-card,character-crest}.tsx`; `src/components/ui/{badge,destiny-wheel}.tsx`
- Pages and config: `src/app/{page,spin/page,how-it-works/page,accessibility/page,cookie-policy/page,characters/[id]/page,characters/[id]/opengraph-image}.tsx`; `src/app/globals.css`; `src/config/wheels.ts`
- Tests: `tests/e2e/{spin,public,interaction}.spec.ts`; `tests/helpers/{spin-fixtures,public-fixtures,random}.ts`; `tests/integration/{migration,public-pages}.test.ts`; `tests/unit/client/{spin-state,character-card-data}.test.ts`; `tests/unit/components/spin-experience.test.tsx`
- Docs: `API.md`, `ASSET_LICENSES.md`, `DECISIONS.md`, `GAME_RULES.md`, `IMPLEMENTATION_PLAN.md`, `PHASE_GATES.md`, `PRIVACY_DATA_MAP.md`, `TEST_REPORT.md`

Deleted: none.

## 4. Testing evidence

### Commands and results (automated)

| Command                                                                                              | Result                                                                                                                                             |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `git diff --check`                                                                                   | PASS                                                                                                                                               |
| `npm run format:check`                                                                               | PASS                                                                                                                                               |
| `npm run lint`                                                                                       | PASS, 0 warnings                                                                                                                                   |
| `npm run typecheck` (app and tests)                                                                  | PASS                                                                                                                                               |
| `npm run test:run`                                                                                   | **414/414** in 32 files, on 5 consecutive full runs (latest code, after the refinement). Before the refinement: 405/405 on 3 runs                  |
| `TEST_DATABASE_URL=… TEST_REDIS_URL=… npm run test:integration`                                      | **122/122** in 5 files (17 new). Run after the main implementation; not re-run after the refinement, which changed no server, database or API code |
| `npm run build` (main implementation)                                                                | PASS                                                                                                                                               |
| `next build` from an isolated copy (refinement; avoids overwriting the running dev server's `.next`) | PASS; `/spin` 20.1 kB route JS                                                                                                                     |
| Client bundle grep (`.next/static`)                                                                  | No `PrismaClient`, `tokenHash`, `hmacSecret`, `rulesHash`, rules hash or `DATABASE_URL`                                                            |

### Mutation checks (bug planted, tests run, code restored)

| Mutation                                            | Result                    |
| --------------------------------------------------- | ------------------------- |
| No server order rule                                | 1 integration test failed |
| Antihero completes without a choice                 | 7 failed                  |
| Choice not locked                                   | 2 failed                  |
| v1 sessions read with v2 rules                      | 1 failed                  |
| Client reveals in canonical order (alignment first) | 6 failed                  |
| Auto-run on resume                                  | 1 failed                  |
| No choice double-submit guard                       | 1 failed                  |
| No dwell                                            | 2 failed                  |
| No final beat                                       | 1 failed                  |
| Skip without stopping sound                         | 1 failed                  |
| Mute without stopping scheduled voices              | 1 failed                  |

### Failures encountered and how they were resolved

- **Type narrowing in the service:** rejection objects carried a union `outcome`. Fixed with a discriminated `Rejected` type.
- **Phase 5 public-field allow-list:** missed the new `antiheroPath` field. Updated, since it's an approved public field.
- **Copy grammar:** "a uncommon villain" was found by a test. Fixed with `withArticle`; this also fixed the Phase 4 share text.
- **Component tests, harness timing:**
  - live-region text was read one render early, so the tests now wait for it
  - a stale button reference was reused after its label changed
  - one sequence test exceeded a 3 s wait under parallel load, so these tests got an explicit 20 s budget
- **Flaky component tests:** after the refinement, 2 of 4 full runs failed. The cause was `animationend` dispatched before the reel's listener effect ran. The tests now flush effects first, and 5 of 5 runs then passed. No product code changed for this.

### Not run, and why

- **Playwright / any browser** (owner instruction): `tests/e2e/spin.spec.ts` was rewritten for the one-click flow, and `public.spec.ts` and `interaction.spec.ts` were adapted. They have **never been executed** and may need fixes.
- **Integration after the refinement:** not needed, because no server code changed.
- **WebKit, screen readers, real devices, CI:** unchanged from earlier phases (blocked or unavailable).

### Manual verification so far

- 2026-10-10, Geetesh: the core flow works. Feedback: the sound was too quiet and the spin too fast; addressed in the refinement, which is **not yet re-tested**.

## 5. Manual verification checklist

Before you start: your local database needs the two new migrations (`npx prisma migrate deploy --config prisma/config.ts`). Your successful manual run suggests they're applied, but I haven't checked your database, because I don't touch it.

| #   | Steps                                                    | Expected                                                                                                                                                          |
| --- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `/spin`, press **Spin Your Destiny** once                | All 11 results reveal automatically: the six stats, the four traits, then alignment; each shows a reaction and pauses about 1.5 s                                 |
| 2   | Watch a stat spin                                        | About 2.6 s, eases in then slows to a long finish; casino ticks are audible and slow with the reel                                                                |
| 3   | Watch the final spin                                     | About 2.5 s of suspense, then a 5 s spin, a 0.7 s hold on the stopped reel, then a bigger reveal pop and the loudest sound of the run                             |
| 4   | Switch to **Cinematic**                                  | A rising drone during spins; a deep impact on each result; a heavier final reveal; nothing harsh or distorted                                                     |
| 5   | Toggle **Sound** off mid-spin                            | Silence immediately, including ticks already scheduled                                                                                                            |
| 6   | **Pause** during a spin, then **Continue**               | The current spin finishes, the run stops; Continue resumes from the next wheel                                                                                    |
| 7   | **Skip to the end** mid-spin and during the final spin   | All results appear at once; no ticks keep playing; an Antihero still stops for the choice                                                                         |
| 8   | Refresh mid-run                                          | Revealed results are unchanged; **Continue** resumes; no automatic restart                                                                                        |
| 9   | Antihero (about 20% of runs; Skip makes repeats quicker) | The choice panel appears; **Save** or **Destroy** completes it; the card shows "Chose to … mankind"; a refresh keeps it; a second, different choice is impossible |
| 10  | Leaderboards                                             | An Antihero is on "All characters" only; existing characters keep their positions apart from normal new entries                                                   |
| 11  | Open the shared link of an Antihero                      | The page shows the path; check the social preview image if you can                                                                                                |
| 12  | OS reduced motion on                                     | No spinning or pop animations; same order, results, reactions and sounds                                                                                          |
| 13  | Keyboard only (Tab, Enter)                               | Start, Pause, Continue, Skip and both choice buttons are reachable; focus goes to the choice heading and then the character name                                  |
| 14  | Audio blocked (e.g. a site setting)                      | The run completes normally without sound                                                                                                                          |

## 6. Outstanding work

- **Manual re-test** of the sound and pacing refinement (criteria 12–14, plus the OG image in criterion 10).
- **Playwright specs** were updated but have never run. Expect possible selector or timing fixes when browser testing is approved.
- **Copy debt (out of scope):** How it works still says the odds "will be published here when the generator goes live" (Phase 1 text).
- **Unrelated file:** `igexport-DeNLzW-RVwB.mp4` is an untracked video in the repository root, not created by me. Keep it out of any commit.
- **Not committed:** everything above is in the working tree only.
- **Carried over:** WebKit blocked (`libavif16`); `npm audit` 11 issues (Phase 8); real screen readers and devices, CI and Upstash not verified.

## 7. Handoff

- **Ready for review:** yes, pending your manual re-test of the refinement.
- **Can dependent phases proceed?** Phase 6 (Admin) is independent of this amendment's code, but per the workflow it needs a security-relevant decision before starting (see the batch summary).
- **Decisions needed from you:**
  1. Confirm the refinement after testing.
  2. Whether to commit this amendment; I won't commit without your instruction.

## Report history

- 2026-10-10: report created. It covers the main implementation and the same-day sound and pacing refinement.
