# Phase 1 — battle-v1 combat engine

Phase: 1 — Combat specification and engine

Status: COMPLETE — Phase 1 implementation and targeted verification; owner balance review pending. The full unit suite has one existing Windows-specific failure documented below.

## Repo findings and assumptions

- Authority: `SpinDestiny_RPG_Codex_Master_Prompt.md`, read completely, and the owner's explicit approval of the Phase 1 implementation plan.
- Existing six stats are integers 1–100. Character IDs are twelve lowercase base36 characters. Generation traits remain display-only in combat v1.
- Implementation was made in the approved checkout, without changing branch, HEAD, or git metadata. The previously untracked master prompt was not modified.
- Restored existing lockfile dependencies. No dependency versions, package manifest, lockfile, environment files, or generation rules changed.
- Local runtime: Node v24.13.0. Sandbox npm reported v11.6.2; the escalated dependency restore reported v11.16.0. Existing DOM-test dependencies declared newer Node engine requirements; tests below still executed. No runtime or package upgrade was performed.
- Snapshot validation is structural, not proof of database eligibility. Live public lookup, trait resolution, visibility/moderation, and authoritative metadata belong to Phase 2. Synthetic balance profiles are equally weighted, not samples from the actual generation distribution.

## Changes made — exact files

- `src/lib/battles/domain.ts`: readonly snapshot/state/result types, strict Zod snapshot normalization and discriminated event schemas.
- `src/lib/battles/rules-v1.ts`: frozen combat version/cap/threshold constants, HP, damage, initiative, terminal resolution.
- `src/lib/battles/action-policy.ts`: approved deterministic attack/guard policy.
- `src/lib/battles/engine.ts`: `simulateBattle(input: unknown): BattleResult`; initializes state, emits ordered events, returns one authoritative winner.
- `tests/helpers/battle-fixtures.ts`: independent snapshot/state fixtures and deep-freeze test utility.
- `tests/unit/battles/rules-v1.test.ts`: 35 tests of arithmetic, initiative, guard policy, and terminal resolution.
- `tests/unit/battles/engine.test.ts`: 31 tests of simulation, replay, canonicalization, copying, invalid inputs, and inactive metadata; includes public Unicode player-name compatibility.
- `tests/unit/battles/balance.test.ts`: one test running all 15,625 ordered profile matchups, reporting balance and checking termination/HP bounds.
- `docs/phase-reports/PHASE_1_COMBAT_ENGINE.md`: this phase record.

## Approved behavior implemented

`maxHP = 100 + round(durability / 2)`. Higher Speed goes first; equal Speed gives Hero initiative. Only ATTACK and GUARD are legal. At or below 35% HP, guard when inactive and previous action is not GUARD; otherwise attack. Guard consumes a turn, never stacks, and is consumed by the next incoming attack. Consuming guard preserves the target's last action; a guarded fighter may attack before guard is consumed.

Normal damage is `max(1, 6 + floor(strength / 5) - floor(target.durability / 12))`. Guarded damage is `max(1, ceil(normal / 2))`. HP clamps at zero; events distinguish calculated damage from actual HP lost on overkill.

KO stops the fight immediately, including on round 20. At the 20-round cap, compare remaining HP ratios by integer cross multiplication, then Durability, Strength, Speed, and finally Hero. The combat rules version is `battle-v1`, independent of the character's numeric `generationRulesVersion`. Intelligence, Stamina, Luck, traits, score, rarity, and display names have no mechanical effect.

Events: ROUND_STARTED, ATTACK_RESOLVED, GUARD_APPLIED, BATTLE_ENDED. Sequences start at one, without gaps; rounds start at one. No timestamps enter deterministic output. At most 61 events. Runtime dependencies are Zod and the local battle modules; existing character/generation imports are type-only. No database, network, model, environment, clock, or randomness calls exist in the engine. Supplied input is copied, not mutated. Readonly types do not constitute runtime freezing of returned results.

## Database and environment

- Migration created: no.
- Migration applied: no.
- Database connected to or modified: no.
- Database/environment configuration changed: no.
- Prisma generation ran during the existing postinstall/build scripts; it generated client files under node_modules and did not apply migrations.
- No API, UI, LLM, background job, or deployment was added.
- No commit, push, merge, or deploy was performed.

## Tests and commands actually run

| Command                                                                                                                                              | Result                                                                                                                                                                                                                                             |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm.cmd ci` in sandbox                                                                                                                              | Exit 1: npm could not write its cache/log directory and reported `Exit handler never called`.                                                                                                                                                      |
| `npm.cmd ci` after explicit sandbox escalation                                                                                                       | Exit 0: 753 packages restored; Prisma Client generated. Installer also reported existing Node engine warnings, five high-severity audit findings, and pending install-script approvals. No automatic audit fixes or script approvals were applied. |
| `node node_modules/vitest/vitest.mjs run tests/unit/battles` before scaffolding                                                                      | Exit 1: three suites could not import the not-yet-created battle modules.                                                                                                                                                                          |
| Same command against throwing implementation scaffolds                                                                                               | Exit 1: 46 failed, 20 passed, 66 total; failures exercised missing combat behavior. Invalid-input throw assertions alone were not sufficient evidence of correctness.                                                                              |
| Same command after implementation                                                                                                                    | Exit 1: 65 passed, one failed; the guard test incorrectly assumed the target's last action must still be GUARD at its next hit. Corrected the expectation and verified last-action preservation through replay. Combat rules were not changed.     |
| `npm.cmd run test:run -- tests/unit/battles --reporter=verbose`                                                                                      | Exit 0: 66 passed, including the balance matrix.                                                                                                                                                                                                   |
| `npm.cmd run test:run -- tests/unit/battles/engine.test.ts --maxWorkers=2`                                                                           | Exit 0: 31 passed after adding Unicode-name compatibility verification. Installed Zod measures string bounds in Unicode code points.                                                                                                               |
| `npm.cmd run test:run -- tests/unit/generation tests/unit/leaderboard tests/unit/client/share.test.ts tests/unit/client/character-card-data.test.ts` | Exit 1: 179 tests passed in 12 files; a worker for rules-v2.test.ts failed to start before its timeout.                                                                                                                                            |
| Same regression command with `--maxWorkers=2`                                                                                                        | Exit 0: 196 tests passed in 13 files. This execution option changed no repository configuration.                                                                                                                                                   |
| `npm.cmd run lint`                                                                                                                                   | Exit 0.                                                                                                                                                                                                                                            |
| `npm.cmd run typecheck`                                                                                                                              | Exit 0: application and test TypeScript projects.                                                                                                                                                                                                  |
| `npm.cmd run build` in sandbox                                                                                                                       | Exit 1: next/font could not fetch the existing Atkinson Hyperlegible and IM Fell English fonts because network access was denied.                                                                                                                  |
| `npm.cmd run build` after explicit sandbox escalation                                                                                                | Exit 0: compiled, typechecked, generated static pages, and produced existing route build output.                                                                                                                                                   |
| `npm.cmd run test:run -- --maxWorkers=2`                                                                                                             | Exit 1: 808 passed, one failed, 809 total; 59 files passed, one failed. Existing Windows path assertion described below.                                                                                                                           |
| `npm.cmd run test:run -- tests/unit/battles --maxWorkers=2 --reporter=verbose` — final battle run                                                    | Exit 0: 67 passed in three files; balance numbers reproduced.                                                                                                                                                                                      |

Only new TypeScript files were formatted with the installed Prettier. No browser or database integration runner was executed.

### Existing full-suite failure

`tests/unit/analytics/normalize.test.ts:196`, test `only the admin analytics page reads the report, and it checks the admin first`, expects `src/app/admin/(console)/analytics/page.tsx`. On Windows it receives an absolute path with backslashes. Its replacement of `process.cwd() + "/"` does not remove the Windows prefix.

The same assertion exists in HEAD. Both that test and src/app are unchanged (`git diff` is empty for those paths). The new battle modules are outside the assertion's src/app scan. This establishes the failure as unrelated to the combat addition; it was documented without changing unrelated tests. The full suite is not claimed to pass.

## Balance results

Profiles: all combinations of Strength, Durability, and Speed from `{1, 20, 50, 80, 100}`; Intelligence, Stamina, and Luck remain 50. 125 profiles; 15,625 ordered matchups, including every side-swapped counterpart.

| Measurement                                             | Result                                   |
| ------------------------------------------------------- | ---------------------------------------- |
| Hero wins                                               | 7,930 / 15,625 — 50.752%                 |
| Villain wins                                            | 7,695 / 15,625 — 49.248%                 |
| KO endings                                              | 13,675 — 87.52%                          |
| Round-cap endings                                       | 1,950 — 12.48%                           |
| Total / mean rounds                                     | 164,225 / 10.5104                        |
| First mover wins, including equal-speed Hero initiative | 8,400 — 53.76%                           |
| First mover wins where speeds differ                    | 6,720 / 12,500 — 53.76%                  |
| Exact mirror matchups won by Hero                       | 125 / 125                                |
| Non-identical side-dependent profile pairs              | 55 / 7,750 unordered pairs — about 0.71% |
| Guard actions / guarded hits                            | 45,175 / 42,400                          |
| Guarded hits dealing 1 HP                               | 0 in this matrix                         |
| Invalid termination or final HP bounds                  | 0                                        |

Victory reasons: KO 13,675; HP_RATIO 1,825; SPEED_TIE 100; SIDE_TIE 25. DURABILITY_TIE and STRENGTH_TIE did not occur in the coarse matrix but are covered directly by unit tests.

Each stat-value band has 3,125 appearances per side. Counts below are winning appearances, not generation-weighted probabilities.

| Stat       | Value | Hero wins | Villain wins |
| ---------- | ----- | --------- | ------------ |
| Strength   | 1     | 500       | 475          |
| Strength   | 20    | 940       | 910          |
| Strength   | 50    | 1,665     | 1,610        |
| Strength   | 80    | 2,255     | 2,195        |
| Strength   | 100   | 2,570     | 2,505        |
| Durability | 1     | 975       | 925          |
| Durability | 20    | 1,200     | 1,150        |
| Durability | 50    | 1,615     | 1,560        |
| Durability | 80    | 1,935     | 1,890        |
| Durability | 100   | 2,205     | 2,170        |
| Speed      | 1     | 1,492     | 1,445        |
| Speed      | 20    | 1,539     | 1,492        |
| Speed      | 50    | 1,586     | 1,539        |
| Speed      | 80    | 1,633     | 1,586        |
| Speed      | 100   | 1,680     | 1,633        |

### Anomalies and recommendations for owner review

- Hero wins every exact mirror matchup, as expected from Hero-first initiative and the final side tie-break. This is intentional asymmetry, not proof of neutral balance.
- Low-Strength/high-Durability fights can remain above the guard threshold and reach the cap. All-1 Strength/all-100 Durability mirrors finish with 130/150 HP per fighter after 20 rounds.
- Guard alternation can prolong mirror fights. The default Strength/Durability/Speed-50 pair reaches the cap with 5 HP per side. Guard does not stack or repeat on consecutive turns.
- Guard cannot reduce a raw 1-HP hit, though no guarded 1-HP hit occurred in this coarse matrix. Its opportunity cost remains a rules-design concern.
- A round-20 KO was observed for identical Strength 20, Durability 1, Speed 1 profiles: Hero wins by KO, not cap tie-breaking.
- No coefficients were adjusted. If the owner wants less mirror bias, fewer cap endings, or different guard behavior, review and approve a versioned rule revision before implementation. These synthetic measurements do not establish balance for actual generated traffic.

## Compatibility, security, moderation and cost

Existing tracked generation, scoring, alignment, session, leaderboard, character sharing, schema, and package files remain unchanged. The 196 targeted regression tests pass. Battle state lives in copied in-memory objects; source character stats and metadata are never written.

No model calls or paid service were introduced. There is no public battle endpoint/page yet. Phase 2 must use authoritative public character lookup and reject hidden/deleted/ineligible fighters. Later public reads, metadata, OG, and narration must make the whole battle unavailable if either fighter becomes hidden or deleted.

## Review and deferred minor findings

An independent read-only reviewer found no Critical or Important engine-rule defects and judged Phase 1 suitable for owner review. Minor findings retained for the owner's next gate:

1. Event schemas accept some impossible combinations: GUARD_APPLIED permits `before.lastAction === "GUARD"`; BATTLE_ENDED permits inverted side values within finalStates. Engine output is correct. Strengthen validation before using these schemas to trust persisted events.
2. Round-20 KO precedence is observed in the balance report but lacks a dedicated fixed-fixture regression assertion.
3. Replay testing reconstructs HP, guards and previous actions, but does not fully assert ROUND_STARTED progression/action order or replay a faster-Villain fixture.

Reviewer considerations retained as boundaries: balance approval is the owner's decision; runtime freezing was not required beyond copied readonly data; persistence/moderation/narration/deployment require their later phases. No unresolved critical or important code finding was left.

## Manual verification and next phase

1. Run `npm.cmd run test:run -- tests/unit/battles --maxWorkers=2 --reporter=verbose` to inspect rules, engine checks, and the `BATTLE_V1_BALANCE` JSON summary.
2. Review the matrix, Hero mirror bias, 12.48% cap frequency, and deferred minor findings above.
3. Review the four new source modules; existing character/leaderboard/sharing implementations have no edits.

Proposed next phase: Phase 2 persistence/API design and additive migration review, after explicit owner approval of Phase 1. No migration, API or UI work has started.

STOP — waiting for owner review at the Phase 1 gate.
