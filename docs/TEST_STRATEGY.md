# SpinDestiny — Test Strategy

> Status: Phase 2 tests implemented (`tests/unit/generation/`, `tests/unit/leaderboard/`, `tests/integration/migration.test.ts`); results in `TEST_REPORT.md`. Phase 3 tests implemented (`tests/unit/server/`, `tests/integration/sessions-api.test.ts`). Phase 4: `tests/unit/client/`, `tests/unit/components/`, `tests/e2e/spin.spec.ts`. Phase 5: `tests/integration/public-pages.test.ts`, `tests/unit/components/{leaderboard,character-page}.test.tsx`, `tests/unit/server/public-data.test.ts`, `tests/e2e/public.spec.ts`. Rules under test: `docs/GAME_RULES.md`.

## Layers

### Unit tests (Vitest)

Location: `tests/unit/`
Scope: Pure domain logic with no I/O dependencies.

Key areas:

- Character generation engine (attribute ranges, scoring, rarity)
- Configuration versioning
- Session token generation and validation
- Consent state transitions
- Input validation schemas (Zod)
- Leaderboard sorting and tie-breaking

Run: `npm run test:run`

### Integration tests (Vitest + real DB)

Location: `tests/integration/`
Scope: Service layer against a test PostgreSQL instance.

Key areas:

- Character persistence
- Session idempotency (concurrent duplicate requests → single character)
- Leaderboard queries and pagination
- Admin auth and authorization
- Consent record persistence
- Moderation actions

Run: `TEST_DATABASE_URL=postgresql://…/postgres npm run test:integration`. The URL's user must be able to `CREATE DATABASE`; tests create and drop their own `sd_test_*` databases and fail (rather than skip) if the variable is missing.

### End-to-end tests (Playwright)

Location: `tests/e2e/`
Scope: Full browser automation against a running dev server.

Required scenarios:

1. New visitor opens landing page
2. User completes full character generation
3. Character is revealed and shareable
4. User views all three leaderboard views
5. User declines non-essential cookies
6. User changes consent preferences
7. User opens donation action (when configured)
8. User uses site on mobile viewport (375px)
9. User navigates by keyboard only
10. Admin logs in and moderates a character
11. Generation retry after simulated network failure

Run: `npx playwright test`

## Test data

- Unit tests: pure functions, no fixtures needed
- Integration tests: seeded test DB, cleaned between runs
- E2E tests: dev server with seeded DB

## Coverage targets

- Unit: 90%+ for generation engine, scoring, rarity
- Integration: all critical paths (idempotency, auth, leaderboard)
- E2E: all 11 scenarios above pass before launch

## CI enforcement

All unit + integration tests must pass on every PR. E2E tests run on main branch before deployment.

## Phase 2 test plan: generation engine (unit, Vitest)

All engine tests inject a deterministic random source. Seeded sources exist only in tests.

### Config validation (Zod)

Valid v1 config passes. Each of these must be rejected:

- stat band weights not summing to 10,000; any weight ≤ 0 or non-integer
- bands with a gap, an overlap, out of order, or not covering exactly 1–100
- a trait wheel without exactly 12 options, or tier weights not summing to 10,000
- duplicate option ids within or across wheels
- tier bonuses other than integers ≥ 0
- rarity thresholds that leave a gap, overlap, or do not cover 6–680
- a missing or extra wheel

### Weighted selection boundaries (stat bands)

Injected draw `r` in [0, 10000) maps to:

| r    | Band        | r    | Band        |
| ---- | ----------- | ---- | ----------- |
| 0    | Feeble      | 1499 | Feeble      |
| 1500 | Ordinary    | 3999 | Ordinary    |
| 4000 | Capable     | 6999 | Capable     |
| 7000 | Strong      | 8999 | Strong      |
| 9000 | Exceptional | 9799 | Exceptional |
| 9800 | Mythic      | 9999 | Mythic      |

Within a band, the lowest and highest draws produce exactly the band's min and max
(1, 20, 21, 40, … 96, 100). Values 0 and 101 are unreachable.

### Weighted selection boundaries (trait tiers)

| r         | Result                    |
| --------- | ------------------------- |
| 0–999     | Common option 1           |
| 5000–5999 | Common option 6           |
| 6000      | Uncommon option 1 (first) |
| 8699      | Uncommon option 3 (last)  |
| 8700      | Rare option 1             |
| 9799      | Rare option 2             |
| 9800–9999 | Legendary                 |

### Scoring and rarity boundaries

| Case                                  | statTotal | traitBonus | Score | Rarity    |
| ------------------------------------- | --------- | ---------- | ----- | --------- |
| Minimum: all stats 1, all Common      | 6         | 0          | 6     | Common    |
| Maximum: all stats 100, all Legendary | 600       | 80         | 680   | Legendary |
| Upper Common                          | 309       | 0          | 309   | Common    |
| Lower Uncommon                        | 306       | 4          | 310   | Uncommon  |
| Upper Uncommon                        | 349       | 0          | 349   | Uncommon  |
| Lower Rare                            | 340       | 10         | 350   | Rare      |
| Upper Rare                            | 399       | 0          | 399   | Rare      |
| Lower Epic                            | 380       | 20         | 400   | Epic      |
| Upper Epic                            | 439       | 0          | 439   | Epic      |
| Lower Legendary from stats alone      | 440       | 0          | 440   | Legendary |
| Lower Legendary with trait bonus      | 400       | 40         | 440   | Legendary |
| Worked example (GAME_RULES.md)        | 324       | 14         | 338   | Uncommon  |

`rarityForScore` throws for 5, 681, non-integers and NaN. Trait bonus for each tier
combination (0/4/10/20 per wheel) is table-tested, including the 80 maximum.

### Exact probabilities

A test computes the exact score distribution from the config by integer convolution
and asserts the five tier probabilities equal `GAME_RULES.md` to 4 decimal places
(59.5464 / 21.7952 / 14.3156 / 3.5024 / 0.8405) and that they sum to exactly 1.
If anyone edits a weight without updating the published rules, this fails.

### Statistical check

With a fixed seed, 200,000 draws per wheel; chi-square goodness-of-fit against the
configured weights at α = 0.001. Fixed seed makes it deterministic, so not flaky.

### Engine properties

- `generateCharacter(config, rng)` performs no I/O; same seeded rng gives identical output.
- 100,000 seeded generations: every value within bounds, `score = statTotal + traitBonus`, rarity matches thresholds.
- The production random source calls `crypto.randomInt` (verified with a spy); no `Math.random` anywhere in `src/lib/generation` (lint rule).
- Rules hash: golden snapshot of the v1 hash; changing any scoring field changes it; changing a display label does not.
- Leaderboard comparator: score desc, then `createdAt` asc, then id asc; shuffled inputs always sort identically. Includes a case where two equal scores have `completedAt` in the opposite order to `createdAt`, proving `completedAt` is ignored.
- Name generator: output always matches `{Title} {Given} the {Epithet}` with each part from the approved lists; injected edge draws pick the first and last entry of each list.
- Name lists:
  - no duplicates within titles, given names or epithets (case-insensitive);
  - no overlap across each pair: titles vs given names, titles vs epithets, given names vs epithets;
  - each entry matches `^[A-Z][A-Za-z'-]*$` (letters, hyphens, apostrophes; no spaces inside an entry);
  - every possible generated name is ≤ 42 characters (the approved lists produce at most 41) and matches `^[A-Z][A-Za-z'-]* [A-Z][A-Za-z'-]* the [A-Z][A-Za-z'-]*$`;
  - no entry, or hyphen-separated part of an entry, matches the review blocklist;
  - lists are not part of the rules hash (adding a word leaves the v1 hash unchanged).

### Database (Phase 2 gate)

- `prisma migrate deploy` succeeds on a fresh database (CI service container).
- `CHECK` constraints (raw SQL in the migration) reject a stat of 0 or 101, a score that is not statTotal + traitBonus, a v1 rarity that doesn't match its score, and an id that isn't 12 lowercase base36 characters.
- Partial leaderboard indexes exist with the expected columns, sort order and `WHERE` predicate (checked in `pg_indexes`), and the planner can use them for the leaderboard query.
- Consistency: `prisma migrate diff --config prisma/config.ts --from-migrations prisma/migrations --to-schema prisma/schema.prisma --exit-code` reports no difference (always run with `--config`; without it Prisma 7.10 exits 0 silently without diffing), and `prisma generate` succeeds and the generated client can write and read a character on the migrated database.
- Ordering: `ORDER BY score DESC, "createdAt" ASC, id ASC` in Postgres returns the same order as the TypeScript comparator for the same rows.
- Collation contract (ADR-021): the test database is created with a locale-sensitive default (`ICU_LOCALE 'da'`); a sensitivity check proves that default reorders the test ids; the catalog shows `"C"` for `id` and for the id key of the primary key and both leaderboard indexes; ids on which Danish and byte order disagree (`aa…`, `zz…`) sort identically in SQL, in keyset pagination and in the comparator. Unit test: the comparator uses code-unit, not locale, comparison.

## Phase 3 test plan: API and sessions (integration, Vitest + real Postgres)

- Starting a session sets an HttpOnly, Secure, SameSite=Lax cookie; DB stores only the token hash.
- Starting again with an open session returns the same session (resume), not a new one.
- 20 concurrent "start" requests with the same idempotency key produce exactly one session and one character.
- Revealing a wheel returns only that wheel; repeat reveals return the same value.
- No response for an unfinished session contains any unrevealed value (asserted on the raw JSON).
- 20 concurrent "complete" requests set `completedAt` exactly once.
- Unknown fields in any body (e.g. `score`, `strength`, `rarity`) → 400; the stored character is unchanged.
- Unfinished and expired characters: absent from all boards; `/characters/[id]` returns 404.
- A session is resumable just before `expiresAt` (7 days) and not after; expired sessions cannot be revealed or completed (clock injected, no real waiting).
- Cleanup deletes expired, unfinished sessions and their characters only after 30 days past expiry; completed characters and open sessions are never touched.
- One open session per visitor: a second "start" with the same cookie resumes and does not consume the new-session rate limit.
- Rate limits (configured small in tests, e.g. 2/min) return 429 with `Retry-After`; windows reset; per-session limits are independent between sessions; the rate-limit store never contains a raw IP.
- Leaderboards: keyset pagination on `(score, createdAt, id)` returns stable, non-overlapping pages; ties resolve by `createdAt` then id; `EXPLAIN` shows the partial index is used.
