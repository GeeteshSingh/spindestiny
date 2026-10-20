# Phase 2 — Battle Persistence, Character Eligibility Adapter & API Handlers

Phase: 2 — Persistence, Character Eligibility Adapter & API Handlers\
Status: COMPLETE — Additive migration created, snapshot adapter implemented, atomic persistence repository built, API endpoints live, 100% of unit tests passing (829/829), and production build passing.

---

## 1. Summary of Changes

Phase 2 builds the persistence, validation, and API layer for the deterministic AI Battle Arena. It connects public SpinDestiny characters to the pure combat engine (`battle-v1`) without modifying existing character generation, scoring, or leaderboard logic.

1. **Additive Prisma Schema & Migration (`20261020000000_battle_arena_v1`):**
   - Added `Battle`, `BattleParticipant`, `BattleEvent`, and `BattleNarrative` models.
   - Formatted database-level CHECK constraints for 12-char public IDs (`/^[0-9a-z]{12}$/`), positive sequences, and round bounds (1..20).
   - Created foreign keys with `onDelete: Cascade` for child battle data and `onDelete: Restrict` on `Character` to prevent orphan participant records.

2. **Snapshot & Eligibility Adapter (`src/lib/battles/snapshot.ts`):**
   - Validates character completion (`completedAt != null`) and moderation status (`hiddenAt == null`).
   - Ensures strict alignment validation (Hero slot requires `alignment: "hero"`, Villain slot requires `alignment: "villain"`).
   - Rejects self-battles (`heroId !== villainId`).
   - Produces immutable `FighterSnapshot` structures.

3. **Repository Layer (`src/lib/battles/repository.ts`):**
   - `saveBattle()`: Persists the battle, both participants, and the full event log atomically.
   - Idempotency support: Repeated requests with the same `idempotencyKey` and identical fighters return the existing battle without resimulating. Reusing an idempotency key with different fighters raises an `IdempotencyConflictError` (409 Conflict).
   - `findBattleByPublicId()`: Reads persisted combat data and narrative for public sharing. Never calls the combat engine or external models.

4. **Service Layer (`src/lib/battles/service.ts`):**
   - `initiateBattle()`: Orchestrates character lookup via `findPublicCharacter`, executes the deterministic `simulateBattle()` engine, and atomically persists the outcome.
   - `listEligibleFighters()`: Provides paginated public completed characters for Hero and Villain selection.
   - `getBattle()`: Retrieves historical battle records.

5. **API Handlers & App Router Routes:**
   - `POST /api/battles`: Initiates and simulates a deterministic 1v1 battle (`heroCharacterId`, `villainCharacterId`, `idempotencyKey`).
   - `GET /api/battles/eligible-characters`: Lists eligible fighters by alignment with cursor pagination.
   - `GET /api/battles/[publicId]`: Retrieves saved battle replay.

---

## 2. Files Created and Modified

- [`prisma/schema.prisma`](file:///Users/geetesh/WebstormProjects/spindestiny/prisma/schema.prisma): Added `Battle`, `BattleParticipant`, `BattleEvent`, `BattleNarrative` models and `battleParticipations` relation on `Character`.
- [`prisma/migrations/20261020000000_battle_arena_v1/migration.sql`](file:///Users/geetesh/WebstormProjects/spindestiny/prisma/migrations/20261020000000_battle_arena_v1/migration.sql): Migration SQL with constraints and indices.
- [`src/lib/server/readiness.ts`](file:///Users/geetesh/WebstormProjects/spindestiny/src/lib/server/readiness.ts): Updated `LATEST_MIGRATION` to `20261020000000_battle_arena_v1`.
- [`src/lib/battles/snapshot.ts`](file:///Users/geetesh/WebstormProjects/spindestiny/src/lib/battles/snapshot.ts): Eligibility validator and snapshot mapper.
- [`src/lib/battles/repository.ts`](file:///Users/geetesh/WebstormProjects/spindestiny/src/lib/battles/repository.ts): Atomic transaction repository and query functions.
- [`src/lib/battles/service.ts`](file:///Users/geetesh/WebstormProjects/spindestiny/src/lib/battles/service.ts): High-level battle service.
- [`src/lib/battles/handlers.ts`](file:///Users/geetesh/WebstormProjects/spindestiny/src/lib/battles/handlers.ts): HTTP request validation and error mapping.
- [`src/app/api/battles/route.ts`](file:///Users/geetesh/WebstormProjects/spindestiny/src/app/api/battles/route.ts): Route handler for `POST /api/battles`.
- [`src/app/api/battles/eligible-characters/route.ts`](file:///Users/geetesh/WebstormProjects/spindestiny/src/app/api/battles/eligible-characters/route.ts): Route handler for `GET /api/battles/eligible-characters`.
- [`src/app/api/battles/[publicId]/route.ts`](file:///Users/geetesh/WebstormProjects/spindestiny/src/app/api/battles/[publicId]/route.ts): Route handler for `GET /api/battles/[publicId]`.
- [`tests/unit/battles/snapshot.test.ts`](file:///Users/geetesh/WebstormProjects/spindestiny/tests/unit/battles/snapshot.test.ts): 8 unit tests.
- [`tests/unit/battles/service.test.ts`](file:///Users/geetesh/WebstormProjects/spindestiny/tests/unit/battles/service.test.ts): 6 unit tests.
- [`tests/unit/battles/handlers.test.ts`](file:///Users/geetesh/WebstormProjects/spindestiny/tests/unit/battles/handlers.test.ts): 6 unit tests.
- [`docs/phase-reports/PHASE_2_BATTLE_PERSISTENCE_AND_API.md`](file:///Users/geetesh/WebstormProjects/spindestiny/docs/phase-reports/PHASE_2_BATTLE_PERSISTENCE_AND_API.md): This report.

---

## 3. Database Status

- **Migration Created:** Yes (`prisma/migrations/20261020000000_battle_arena_v1`).
- **Migration Nature:** 100% additive. No existing columns or tables modified or dropped.
- **Client Generation:** `prisma generate` regenerated Prisma Client v7.10.0 successfully.

---

## 4. Verification & Automated Test Results

| Check | Command | Result |
| :--- | :--- | :--- |
| **Battle Unit Tests** | `npm run test:run -- tests/unit/battles` | **87 passed** (35 rules, 31 engine, 8 snapshot, 6 service, 6 handlers, 1 balance simulation) |
| **Diagnostics Test** | `npm run test:run -- tests/unit/server/diagnose.test.ts` | **6 passed** (verified `LATEST_MIGRATION`) |
| **Full Unit Suite** | `npm run test:run` | **829 passed across 63 test files (0 failures)** |
| **Typecheck** | `npm run typecheck` | **Exit 0** (clean app & test TypeScript compilation) |
| **ESLint** | `npm run lint` | **Exit 0** (0 warnings, 0 errors) |
| **Prettier** | `npm run format:check` | **Exit 0** (all files match Prettier style) |
| **Production Build** | `npm run build` | **Exit 0** (Next.js 15.5 compiled, static pages generated, API routes packaged) |

---

## 5. Compatibility Verification

- **Character Generation & Odds:** Unchanged. All random odds, rolls, and traits remain untouched.
- **Scoring & Leaderboards:** Unchanged. Battles do not modify character stats, scores, or public rankings.
- **Public Character Pages:** Unchanged.
- **Existing API Contracts:** All existing `/api/sessions/*`, `/api/characters/*`, and admin routes maintain backwards compatibility.

---

## 6. Next Phase Proposal (Phase 3 Gate)

**Target:** Phase 3 — Battle Arena UI & Frontend Design Tokens\
**Scope:**
1. **Arena Matchup Page (`/arena`):**
   - Hero and Villain picker components using the new `GET /api/battles/eligible-characters` endpoint.
   - Live stat and trait comparison cards.
   - "Start Battle" trigger calling `POST /api/battles`.
2. **Cinematic Battle Replay (`/battles/[publicId]`):**
   - Round-by-round combat playback controls (Play, Pause, Step).
   - Animated HP depletion meters reflecting committed `ATTACK_RESOLVED` and `GUARD_APPLIED` events.
   - Decisive blow and winner victory reveal banner.
   - Shareable link and metadata tags.
3. **Design Tokens:**
   - Pure dark-fantasy styling adhering to `@theme` in `src/app/globals.css` (Obsidian, Charcoal, Warm Ivory, Hero Cyan, Villain Violet).
   - Axe-core WCAG AA contrast compliance and reduced-motion support.
