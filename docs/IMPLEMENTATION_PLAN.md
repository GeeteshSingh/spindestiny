# SpinDestiny — Implementation Plan

> Source of truth for phase sequencing and scope. See PHASE_GATES.md for acceptance criteria.

## Phase sequence

| Phase | Description                            | Key deliverables                                                                                                     |
| ----- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 0     | Bootstrap                              | Scaffold, tooling, Docker, Prisma baseline, health endpoint, docs, CI                                                |
| 1     | Design system + all routes             | Design tokens, reusable components, all page routes                                                                  |
| 2     | Generation engine (approved scope)     | Character model, randomization, scoring, rarity, Prisma schema                                                       |
| 3     | Generation API + sessions              | Idempotent spin API, session management, rate limiting                                                               |
| 4     | Wheel UI + animations                  | Spin flow, animated reveals, character card, keyboard nav. **Amendment A (proposed):** automated roulette, see below |
| 5     | Leaderboards + sharing                 | Public character pages, OG meta, leaderboard views, pagination                                                       |
| 6     | Admin                                  | Admin auth, dashboard, moderation, audit log                                                                         |
| 7     | Privacy + legal + UPI                  | Cookie consent, legal pages, contact form, donation section                                                          |
| 8     | Security + accessibility + performance | Headers, CSP, a11y audit, Lighthouse, rate limiting                                                                  |
| 9     | Advertising adapter                    | Disabled-by-default ad slots, consent gating                                                                         |
| 10    | Test suite + production build          | Full Vitest + Playwright suite, build verification                                                                   |
| 11    | Deployment + docs                      | Vercel config, deployment guide, operations runbook, launch checklist                                                |

## Phase 2 and 3 scope (owner decision, 2026-10-10)

- **Phase 2:** pure generation engine, rules v1 config and validation, scoring, rarity, name generation, Prisma schema, first migration, and the tests/CI for those. No API, sessions, cookies, resumption or rate limiting.
- **Phase 3:** APIs, sessions, cookies, resumption, idempotency, rate limiting, retention cleanup.

## Phase 4 Amendment A: automated roulette (approved 2026-10-10 with Option A; implemented, awaiting owner review)

**Placement.** The roadmap above is unchanged. This feature reworks the spin flow and reveal animations, which are Phase 4 deliverables ("Wheel UI + animations"), so it is recorded as a dated amendment to Phase 4 and is to be implemented **before Phase 6** (Admin, unrelated). It is not Phase 6. It also touches contracts from earlier phases (rules engine: Phase 2; session API: Phase 3; public pages: Phase 5), changed here only as far as the feature needs. The reaction catalogue built here is the starting point for Phase 12's reaction engine. Decisions: ADR-026 (proposed). Gate: `PHASE_GATES.md`, Phase 4 Amendment A.

### Scope

1. **One click runs the whole reveal.** "Spin Your Destiny" (the existing start button, renamed) starts the session and an automatic sequence: spin, decelerate, land on the server's stored result, show it prominently with a reaction, pause about 1.5 s, then the next spin. No per-wheel buttons.
2. **Fixed reveal order:** Strength, Speed, Intelligence, Durability, Stamina, Luck, Primary power, Secondary ability, Weapon, Companion, then **Alignment last** with a longer build-up and a distinct reveal effect.
3. **Antihero** as a third alignment (Hero 40%, Villain 40%, Antihero 20%) in a new rules version (ADR-026).
4. **Antihero branch:** when the stored alignment is Antihero, the sequence stops and offers **Save Mankind** or **Destroy Mankind**. The choice is persisted server-side and is permanent; the character completes only after it.
5. **Reactions:** an original, configurable catalogue mapping each result (stat value band, trait tier and option, alignment, Antihero path) to short comments, with fallbacks and no repeat within one sequence. Presentation only.
6. **Sound:** casino style (ticks that slow down, stop click) and cinematic style (rising tension, impact on reveal), switchable, with a mute control. Synthesised in the browser with the Web Audio API: no audio files, no new dependency, no licensing question. Playback failures are ignored silently.
7. **Controls:** Pause/Resume and "Skip to the end" (WCAG 2.2.2: content that moves or updates automatically for more than 5 s must be pausable). Skip still reveals in order and still stops for the Antihero choice.
8. **Display:** the Antihero path appears on the completed card, the public character page and its metadata/OG image. Antiheroes appear on the all-characters board only.

### Explicit exclusions

Visual redesign (reuse the existing components and tokens; one new "roulette stage" component), reactions on the public page or OG image, AI-generated commentary, event recording, reels/Instagram, any monetization, changes to stats, bands, traits, bonuses, score formula, rarity thresholds, leaderboard order or the season, and any change to existing characters.

### User flow

1. `/spin`: one **Spin Your Destiny** button (plus sound style and mute).
2. Click: session starts (existing idempotent start), then for each wheel in order: the stage spins and decelerates, lands on the stored value, the result and its reaction are shown and announced, a 1–2 s pause follows, then the next spin starts automatically.
3. Alignment last: longer build-up and a distinct reveal.
4. Hero or Villain: the completed card appears automatically.
5. Antihero: the sequence pauses on two clearly labelled choices with their narrative lines. After confirmation the choice is saved and the card appears.
6. Refresh or return mid-sequence: everything already revealed is shown at once, with **Continue** to resume (one click; browsers need a user action before sound can play). An Antihero awaiting a choice reopens on the choice.
7. Reduced motion: no spinning or deceleration; each result appears after a short pause with its reaction; the order, pauses, controls and announcements stay the same.

### Minimal technical changes (current architecture)

- **Rules (Phase 2 code):** a new `rules-v2.ts` = v1 with `alignments` hero 4,000 / villain 4,000 / antihero 2,000 (of 10,000). Only new sessions use v2. `rules-v1.ts`, its validation and its locked hash (`562b54ee…3206`) stay byte-for-byte unchanged: the schema accepts the alignment set each version declares (v1: hero and villain; v2: hero, villain and antihero). A small registry resolves the rules from each character's stored `rulesVersion`, so **sessions already open at deployment keep their original v1 character and finish under v1** (their alignment was fixed at start and can only be Hero or Villain), and every existing character keeps its v1 results, score, rarity and rank.
- **Schema:** migration 1 adds `ANTIHERO` to the `Alignment` enum (on its own, because PostgreSQL can't use a new enum value in the transaction that adds it). Migration 2 adds the nullable `antiheroPath` column (new enum `SAVE` / `DESTROY`) and CHECK constraints: a path only for Antiheroes; a completed Antihero must have one. Existing rows are valid unchanged; no backfill.
- **Session service and API (Phase 3 code):**
  - Reveal order enforced on the server: `POST /api/sessions/current/reveals` returns **409 `out_of_order`** unless every earlier wheel is revealed. Repeating an already revealed wheel still returns the same value.
  - `complete` ("Skip to the end") reveals the rest in order.
  - Revealing the last wheel completes a Hero or Villain as today. An Antihero stays open, and the session view gains `pendingChoice: "antihero_path"`.
  - New `POST /api/sessions/current/antihero-path` `{ "path": "save" | "destroy" }`, under the existing row lock, same-origin check and rate limits:
    - sets the path and `completedAt` in one transaction
    - repeating the same path returns 200
    - a different path once one is set returns **409 `choice_locked`**
    - for a non-Antihero or an unfinished sequence it returns 409
  - Public character and leaderboard entries: `alignment` may be `antihero`, and `antiheroPath` is added (null otherwise). Additive JSON changes.
- **Leaderboards (Phase 5 code):** no query change. Side boards already filter on HERO or VILLAIN, so Antiheroes appear on "All characters" only and get no side rank. The character page shows "Antihero, saves mankind" or "Antihero, destroys mankind".
- **Client (Phase 4 code):**
  - a sequence controller (pure reducer plus timer effects, testable with fake timers)
  - a roulette stage reusing `DestinyWheel` and `Reel` with deceleration
  - `src/config/reactions.ts` with a pure `selectReaction()`
  - `src/lib/client/audio.ts`, Web Audio, every call guarded
  - Antihero choice dialog, Pause/Skip/Mute controls
  - the existing live region for announcements
  - Sound style and mute remembered in `localStorage` (functional preference, wrapped in try/catch; disclosed in the cookie policy).
- **Unchanged:** scoring, rarity, names, ranking order, id format, session lifetimes, cleanup, rate limits, share URL.

### TDD and regression strategy (no browser testing unless Geetesh approves it)

Tests are written before the code they cover. Only the non-browser suites are run.

- **Unit (first):**
  - rules v2 validates, and its hash differs from v1
  - v1 hash still `562b54ee…3206`
  - alignment probabilities exactly 40/40/20 from the config, plus a seeded chi-square test
  - stat, trait and score distributions identical to v1
  - draw order documented
  - reaction catalogue: every stat value 1–100 for every stat, every trait option, every alignment and path maps to at least one valid reaction; fallbacks apply; no repeat within a sequence; same input gives the same output
  - sequence controller with fake timers: one click starts; strict order; alignment last; a single active sequence; pause, resume and skip; Antihero stop; resume after refresh; reduced-motion timing; audio errors don't stop the sequence
  - audio module against a fake `AudioContext`, including a blocked one
- **Integration (real Postgres):**
  - order enforcement (409)
  - repeated and concurrent reveals return the same value
  - Antihero not completed or public before the choice
  - 20 concurrent path submissions: one wins; same path gives 200; different path gives 409
  - path survives resume
  - a v1 open session still finishes as v1 (Hero or Villain only)
  - existing completed characters unchanged
  - migration tests: enum, column, constraints
  - leaderboards: Antihero on "all" only; order and pagination contracts unchanged
  - public page and API show the path and no private fields
- **Regression:** the existing scoring, rarity, leaderboard-order, collation, visibility and sharing tests stay green.
- **Existing Playwright specs** (`spin.spec.ts`, parts of `public.spec.ts`) assume per-wheel buttons. They will be updated to the new flow but **not run**, and will be reported as not run until browser testing is approved.
- **Checks to run:** format, lint, typecheck, unit, integration, production build.

### Risks

- **The ordering rule** is the only non-additive API change. Only the bundled client uses the API.
- **Sequence length:** about 30–45 s at the default timings; Skip and Pause mitigate.
- **Antihero choice never made:** the session expires unfinished after 7 days and is deleted 30 days later (existing policy), so it is never published.
- **Reaction copy:** must stay original and avoid anything targeting real people or protected groups. The full catalogue is shown to the owner for review in the implementation report.
- **Two tabs on the same session:** both may animate, but results are identical (server idempotency), and the path choice is first-wins with 409 for the other tab.

### Decisions

**Settled by the owner (2026-10-10):**

- **Leaderboard policy:** Antiheroes appear on "All characters" only, never on the Hero or Villain board, with no Antihero board. Leaderboard order, tie-breaks and scoring are unchanged.
- **Existing characters:** rules v1, its hash and every existing result, score, rarity and rank stay unchanged. New odds go in a new rules version (v2). Unfinished sessions keep their original rules version.

**Season policy: decided 2026-10-10, Option A** (rules v2 in season 1, an explicit owner-approved exception). The analysis that informed the decision: `GAME_RULES.md` ("Changing the rules") requires a change to odds to be proposed with a new season or a separate leaderboard. That rule is **not** overridden here; the options are:

|                               | Option A: v2 in season 1 (**proposed exception, recommended as least disruptive**)                                                                                                                                                                                            | Option B: v2 starts season 2 (follows the existing rule)                                                                                                                                                                                |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rule status                   | Needs the owner's explicit exception to the season clause                                                                                                                                                                                                                     | Complies as written                                                                                                                                                                                                                     |
| Existing characters on boards | Stay listed with their current ranks; new characters join the same boards                                                                                                                                                                                                     | **Disappear from all boards and the home "Featured" section**, because every leaderboard query filters on `CURRENT_SEASON`. Their pages still work, but show no rank. Keeping them visible would need season-archive views (new scope). |
| Fairness                      | The all-characters ranking uses score only, whose distribution is identical in v1 and v2. Side boards are ranked by score within one alignment. Effect: new Hero and Villain characters arrive at 40% each instead of 50%, so those boards grow more slowly; no score effect. | Clean separation: season 2 boards contain only v2 characters.                                                                                                                                                                           |
| Work                          | No extra work                                                                                                                                                                                                                                                                 | Bump `CURRENT_SEASON` and stamp new characters with season 2; decide what happens to season 1 (hidden or archived)                                                                                                                      |

The owner chose Option A.

Assumptions recorded for review (ADR-026): the Antihero choice is permanent once confirmed; resuming needs one click on **Continue**; sound and mute preferences are kept in `localStorage`.

### Approval gate

Approved by the owner on 2026-10-10 with Option A, and implemented. Phase 6 still requires its own explicit approval.

## Deferred (post-launch)

- Phase 12: Spin-to-reel event recording + reaction engine + video rendering (builds on the live reaction catalogue from Phase 4 Amendment A; Phase 12 keeps combination rules, selection history, the optional AI provider and event recording). **Implemented 2026-10-10** (ADR-031, `docs/phase-reports/PHASE_12_REEL_GENERATION.md`); a real render is pending the owner's manual run
- Phase 13: Instagram publishing. **Implemented 2026-10-10** (ADR-032, `docs/phase-reports/PHASE_13_PUBLISHING.md`); a real publication is blocked on Meta credentials
- Phase 14: Admin video queue. **Implemented 2026-10-10** (ADR-033, `docs/phase-reports/PHASE_14_ADMIN_REEL_DASHBOARD.md`); browser checks pending
- Phase 15: E2E automation testing for reel pipeline. **Done 2026-10-10** (ADR-034, `docs/phase-reports/PHASE_15_PIPELINE_TESTING.md`): 14/14 scenarios pass with mocks; a real render and upload remain manual
- **Final readiness review (2026-10-10):** `docs/phase-reports/FINAL_READINESS_REVIEW.md`. Verdict: not ready for public launch. Phases 4A–15 are implemented and locally tested; browser verification, operator details, legal review and production infrastructure remain; Instagram and ads are deferred
- Final phase: frontend redesign per `final_instructions.md`, only after all product phases above, including the reel workflow, are complete and approved

## Architecture reference

See `docs/ARCHITECTURE.md`.
