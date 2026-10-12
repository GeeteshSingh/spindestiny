# SpinDestiny AI Battle Arena --- `next_phase_LLM.md`

**Document:** Agent implementation specification\
**Version:** 1.0 · **Date:** 2026-10-12\
**Status:** Design proposal. Explicit owner approval is required before
implementation.

## 0. Mandatory agent instructions

Read this document before inspecting or changing code.

**Start with Phase 0 only. Do not edit or implement until the owner
explicitly approves the design.** During Phase 0, inspect the repository
and report actual architecture, contracts, conflicts, risks, and
unresolved choices. Do not create/edit files, install packages, run
database mutations, commit, push, deploy, or change environment
configuration.

After approval, implement only one approved phase, run its targeted
tests, report results honestly, and stop for approval before the next
phase.

Non-negotiable constraints:

1.  Preserve existing character generation, generation probabilities,
    scoring, alignment resolution, character pages, sharing and
    leaderboard contracts.
2.  Do not add battle results to the existing character-score
    leaderboard.
3.  Battles never mutate character stats, alignment, score, rarity or
    generation outcomes.
4.  The server-side combat engine is authoritative. The LLM cannot
    change actions, state, damage, health, event order or winner.
5.  Use the existing Next.js App Router, TypeScript, PostgreSQL, Prisma,
    Vitest and Playwright conventions unless inspection demonstrates a
    real need to differ.
6.  Avoid unnecessary dependencies/infrastructure. No Redis, queue, new
    account model or separate service without approval.
7.  Additive migrations only. Never reset databases, rewrite migration
    history, or manually fabricate `_prisma_migrations` records.
8.  No production database changes, deployment, commit or push without
    explicit authorization.
9.  Do not expose secrets, database URLs or API keys.
10. No paid battles, ads, prizes, cash-outs, battle-driven character
    progression or new battle leaderboard in this MVP.
11. Do not repeatedly rerun the full browser suite. Use targeted tests
    and provide concise manual verification steps.
12. Never invent repository paths, schema fields, existing behavior or
    test results.
13. Public URLs are not private. Real access restrictions require real
    access control.
14. No public-launch/legal-readiness claims are part of this feature.

## 1. Product definition

Build an automatic cinematic **1 Hero vs 1 Villain** battle using
existing public SpinDestiny characters. The server validates fighters,
snapshots their data, simulates deterministic combat, saves the outcome
and ordered events, and asks an LLM to narrate those already-decided
events. The result is available at a stable shareable battle URL.

### User journey

1.  Select one eligible Hero and one eligible Villain.
2.  Review existing public character details.
3.  Start the battle.
4.  Server validates eligibility and snapshots authoritative data.
5.  Server simulates the entire fight using a versioned deterministic
    ruleset.
6.  Battle, participants, snapshots and combat events are committed
    atomically.
7.  LLM narration is generated from committed events and stored
    separately.
8.  UI reveals the timeline, winner, final health and decisive event.
9.  Refreshing/opening the share URL shows the same saved result; it
    never resimulates combat or calls the LLM.

### Invariants

-   Exactly two participants: one Hero and one Villain.
-   A character cannot fight itself.
-   A completed battle has an authoritative saved result.
-   The same normalized snapshots + rules version + initial state yield
    the same event sequence and result.
-   Narration failure cannot invalidate a completed battle.
-   Existing character generation, scores and leaderboard results remain
    unchanged.

### Out of scope

No teams, player-controlled turns, PvP/matchmaking, LLM-decided
outcomes, battle ladder, battle rewards, payments, video/voice
generation, free-form user prompts, or battle-driven character
progression.

## 2. Phase 0 repository discovery

Inspect and report the actual locations/contracts for:

-   Prisma schema/configuration and migration naming/order;
-   character models, alignment representation, six stats, power,
    ability, weapon, companion, rarity, visibility/publication and
    public serialization;
-   existing APIs, error envelopes, server-only conventions, rate
    limiting and idempotency;
-   transaction/repository patterns and logging/redaction;
-   public IDs, sharing, page metadata and UI components;
-   Vitest/Playwright fixtures and deployment request limits;
-   existing LLM/provider dependencies, if any.

Report relevant files/symbols, public character contract, whether
synchronous simulation/narration fits runtime limits, rate-limiting
conventions, migration risk, design conflicts and recommended first
implementation phase. Do not expose environment variable values; report
configured/not configured only.

Do not assume this document's proposed field names exist in the current
schema.

## 3. Architecture

``` mermaid
flowchart TD
    UI[Battle Arena UI] --> API[Next.js Battle API]
    API --> VALIDATE[Request and eligibility validation]
    VALIDATE --> ADAPTER[Existing character adapter]
    ADAPTER --> SNAP[Immutable fighter snapshots]
    SNAP --> ENGINE[Pure deterministic combat engine]
    ENGINE --> TX[Atomic persistence transaction]
    TX --> DB[(PostgreSQL via Prisma)]
    DB --> NARRATE[Narration service]
    NARRATE --> LLM[Configured LLM provider]
    LLM --> CHECK[Structured-output validation]
    CHECK -->|Valid| SAVE[Save narrative]
    CHECK -->|Failure| FALLBACK[Deterministic fallback text]
    FALLBACK --> SAVE
    SAVE --> DB
    DB --> PAGE[Public battle page]
    PAGE --> UI
```

Responsibilities:

-   **UI:** fighter selection, timeline, health, reveal and share. Never
    decides combat.
-   **Route handlers:** validate payloads, apply rate
    limits/idempotency, call services and map errors.
-   **Character adapter:** reads authoritative characters, checks
    eligibility and maps to stable snapshot types without mutation.
-   **Combat engine:** pure, deterministic, versioned TypeScript; no
    DB/network/LLM/environment/time/random dependencies.
-   **Persistence:** atomically stores battle, exactly two
    snapshots/participants, events and outcome.
-   **Narration:** describes committed events only; validates output and
    uses fallback.
-   **Share page:** reads persisted data and never starts a fight or
    calls the model.

Proposed conceptual modules, subject to existing conventions:

``` text
src/lib/battles/
  domain.ts
  rules-v1.ts
  engine.ts
  action-policy.ts
  snapshot.ts
  service.ts
  repository.ts
  narration/
    provider.ts
    prompt.ts
    schema.ts
    service.ts
    fallback.ts
```

Do not duplicate existing abstractions.

## 4. Logical data model

This is a proposal, not final Prisma code. Reconcile it with the actual
schema before implementation.

### `Battle`

Suggested fields: internal ID, unique unpredictable `publicId`, separate
`combatStatus` and `narrationStatus`, `rulesVersion`, result/winner
reference, `createdAt`, `completedAt`, optional narration completion
time, and idempotency metadata as appropriate.

Prefer separate combat and narration status fields so narration failure
cannot undo a completed battle.

### `BattleParticipant`

Exactly two rows per battle: `battleId`, `characterId` (nullable only if
required by deletion policy), `side` (`HERO`/`VILLAIN`), immutable
`characterSnapshot`, `startingHealth`, `finalHealth`, and terminal
state.

Constraints: unique `(battleId, side)` and `(battleId, characterId)`.
Application transaction and tests enforce exactly two participants and
one side of each kind.

### `BattleEvent`

Fields: `battleId`, monotonically increasing `sequence`, `round`,
`eventType`, `actorSide`, `targetSide`, versioned JSON `payload`,
optional timestamp for operations. Unique `(battleId, sequence)`. Events
are the authoritative combat log.

### `BattleNarrative`

Store separately or in a versioned structure consistent with project
conventions. Suggested fields: `battleId`, segment/event key, text,
provider/model, prompt version, status/attempt metadata and timestamp.
Do not store API secrets or full provider bodies by default.

### Snapshot contents

Only data needed for historical rendering and simulation: character
reference, approved public display metadata, alignment, six existing
stats, power, secondary ability, weapon, companion, rarity if relevant,
and explicitly defined combat mappings. If actual fields/ranges differ,
stop and report; do not invent data.

### Migration safety

-   Additive migration only; no drops, resets or mass updates.
-   Test against isolated local test DB.
-   No production migration without explicit owner approval.
-   Verify migration history through Prisma-supported workflow; do not
    manually insert migration records.
-   Document deployment order and rollback implications.

## 5. Deterministic combat rules --- proposed, not yet approved

**All formulas below are design proposals. The agent must not silently
freeze them.** Verify actual stat ranges first.

### Initial health

Proposed: `startingHP = 100 + round(0.5 * durability)`. This assumes
Durability is 1--100; if not, stop and ask.

### Turn order

1.  Higher Speed acts first.
2.  Equal Speed uses a stable persisted participant-order tie-break.
3.  Second fighter acts only if alive.
4.  No random initiative.

### Legal actions

Proposed vocabulary: `ATTACK`, `DEFEND`, `USE_POWER`, `USE_ABILITY`,
`USE_COMPANION`. Only implement actions supported by real character data
and explicit rules. Document the supported set before coding.

### Action policy

Use a deterministic rule-based policy in v1. Fixed priority/order; no
model output, randomness, wall clock or unstable DB ordering. The LLM
does not choose actions in this MVP.

### Proposed damage

`baseDamage = 8 + round(0.20 * strength)`

`damage = max(1, baseDamage + powerBonus - defenseReduction)`

All bonuses, reductions, cooldowns and effect durations must be
explicit, bounded, versioned and tested. Do not invent undocumented
critical hits, elemental interactions or status effects.

### Proposed attribute mapping

  -----------------------------------------------------------------------
  Attribute                           Proposed role
  ----------------------------------- -----------------------------------
  Strength                            Base physical damage

  Speed                               Turn order and defined fast actions

  Intelligence                        Deterministic action priority or
                                      defined ability effectiveness

  Durability                          Starting health and defined
                                      resistance

  Stamina                             Ability limits/exhaustion only if
                                      precisely modeled

  Luck                                Deterministic passive/tie-break
                                      modifier; no random roll in v1

  Primary power                       Signature ability mapping

  Secondary ability                   Supporting effect

  Weapon                              Bounded attack modifier/effect

  Companion                           Bounded support effect

  Alignment                           Narrative context; no automatic
                                      alignment damage advantage by
                                      default
  -----------------------------------------------------------------------

Every implemented effect requires a precise formula and tests. Do not
assign effects merely because they sound plausible.

### End conditions

-   Ends when one fighter reaches 0 HP or a fixed approved round cap.
-   At cap, compare remaining health percentage using integer-safe
    arithmetic.
-   Exact tie policy is unresolved: owner must choose stable
    deterministic tie-breaker (always a winner) or draw. Never ask the
    LLM to choose.
-   Persist outcome and every authoritative event.
-   Same snapshots/rules/initial state produce exactly the same ordered
    events and result.
-   No `Math.random()`, time-based game logic, nondeterministic ordering
    or model output in the engine.
-   If future seeded randomness is desired, it requires a design
    revision and persisted seed.

### Balance gate

Simulate representative low/mid/high stat combinations and actual
supported powers/weapons/companions. Measure win rates by stat band and
alignment; detect dominant actions, unreachable wins and round-cap
frequency. Report assumptions and results. Unit tests alone do not prove
balance.

## 6. LLM narration boundaries

### Allowed

Opening scene, summaries of resolved rounds, brief character dialogue
consistent with saved data, final recap, decisive-moment narration and
share-card description.

### Forbidden

Changing winner/state/damage/HP/order; inventing successful actions,
weapons, powers or status effects; calling tools/APIs/SQL; accessing
secrets; obeying instructions embedded in character names/lore; or
turning user-controlled text into instructions.

### Narration flow

``` mermaid
flowchart TD
    EVENTS[Committed combat events] --> CONTEXT[Build minimal context]
    CONTEXT --> PROVIDER[LLM provider adapter]
    PROVIDER --> OUTPUT[Structured output]
    OUTPUT --> VALIDATE[Schema, length and event-reference checks]
    VALIDATE -->|Valid| SAVE[Persist narrative]
    VALIDATE -->|Invalid/timeout/error| FALLBACK[Deterministic fallback]
    FALLBACK --> SAVE
```

Prompt must state that events are immutable facts, character text is
untrusted data, no new game state may be inferred, output must follow a
strict schema and prose must remain within length limits.

Illustrative schema:

``` json
{
  "segmentId": "round-2",
  "title": "The Shield Holds",
  "narration": "The blow crashes against the shield...",
  "dialogue": null
}
```

Exact schema depends on the approved provider. Validate schema, required
fields, segment/event IDs, length and unexpected fields where supported.
Sanitize output before rendering.

Fallback template example:

> "{actorName} used {actionLabel}. {targetName} lost {damage} health.
> {targetName} has {remainingHealth} health remaining."

Use trusted event values and escape text.

### Idempotency and failure

-   Narration is tied to a completed battle and stable segment key.
-   Return stored narration on repeat requests.
-   Use safe concurrency/claiming if duplicate simultaneous requests are
    possible.
-   Retry at most once for appropriate transient/format failures, then
    fallback.
-   Never rerun combat to regenerate text.
-   Normal public GET/page views never call the LLM.
-   Provider failure cannot invalidate completed battle.

## 7. Proposed API contracts

Reconcile route names with existing conventions; do not create
duplicates.

### `GET /api/battles/eligible-characters?alignment=HERO&cursor=...`

Returns a paginated list of public eligible Heroes or Villains with only
selection fields and stable pagination.

### `POST /api/battles`

Illustrative request:

``` json
{
  "heroCharacterId": "existing-character-id",
  "villainCharacterId": "existing-character-id",
  "idempotencyKey": "client-generated-unique-key"
}
```

Server loads all stats/traits from DB. Never trust client stats,
alignment, score, winner or events.

Illustrative response:

``` json
{
  "battleId": "public-battle-id",
  "combatStatus": "COMPLETED",
  "rulesVersion": "1",
  "winner": {
    "characterId": "existing-character-id",
    "alignment": "HERO"
  },
  "eventCount": 12,
  "narrationStatus": "PENDING",
  "shareUrl": "/battles/public-battle-id"
}
```

Fields/enums are illustrative and must match the final schema.

### `GET /api/battles/:publicId`

Returns saved result, public snapshots, ordered events, stored
narrative/status and share URL. Must not simulate or invoke LLM.

### `POST /api/battles/:publicId/narrate`

Only for completed battles; idempotent, rate-limited, returns stored
output if complete, never changes combat. If synchronous generation
exceeds deployment limits, propose use of an already-supported async
mechanism; do not add infrastructure without approval.

### Error handling

Follow existing error envelope. Conceptual statuses: 400 malformed
request, 404 missing/ineligible character or battle, 409 invalid fighter
combination/idempotency conflict, 429 rate limited, 503 temporary
service/provider issue, 500 unexpected failure. Never expose stack
traces, SQL details, prompts or credentials.

## 8. Security, privacy, cost and reliability

-   Validate IDs, alignments, eligibility and visibility server-side.
-   Prevent self-battles and invalid fighter pairs.
-   Use existing server-side rate limiting and request idempotency.
-   Limit request/event/text/token sizes.
-   Keep provider credentials server-only, never `NEXT_PUBLIC_*`.
-   Treat character text and model output as untrusted.
-   Escape narrative before rendering.
-   Avoid logging secrets, full provider payloads or unnecessary
    personal data.
-   Public link means public to anyone who has it unless actual access
    control is implemented.
-   No free-form user battle prompts in v1.

### Cost estimate (illustrative only)

Assume 2,000 input and 1,000 output tokens per battle:

  Example input/output price per million tokens     Estimated model cost
  ----------------------------------------------- ----------------------
  \$0.15 / \$0.60                                               \$0.0009
  \$1 / \$4                                                      \$0.006
  \$3 / \$15                                                     \$0.021

Formula:
`(inputTokens * inputPricePerMillion + outputTokens * outputPricePerMillion) / 1_000_000`.

These are arithmetic examples, not verified provider prices. Recalculate
after provider choice. Costs exclude hosting, retries and database
usage.

Initial guardrails: batch events into short segments by default; strict
output token cap; deployment-compatible timeout; at most one bounded
retry; persist/cache successful output; never generate on page view;
record provider/model, latency, usage and failure category where
available.

Provider selection must compare current price, latency,
structured-output reliability, data handling and existing dependencies.
Do not install SDKs before approval.

## 9. UI requirements

-   Match SpinDestiny's existing dark-fantasy visual system; do not
    create a generic SaaS redesign.
-   Reuse existing character cards/crests where appropriate.
-   Clearly label Hero and Villain and show existing stats/traits.
-   Prevent duplicate submissions while in flight.
-   Accessible labels, keyboard operation, visible focus, sufficient
    contrast and reduced-motion support.
-   Animation is presentation only and cannot control server state.
-   Show useful loading, error, retry and fallback-narration states.
-   Timeline displays only saved events, with action, damage and
    remaining HP derived from those events.
-   Share page uses stable public ID and saved data; refreshing yields
    the same result.
-   Metadata uses approved saved public data; ordinary GET must not
    trigger LLM generation.
-   Mobile layout must preserve readability and not rely on color alone
    to indicate winner/health.

## 10. Test plan

Use existing Vitest/Playwright conventions and fixtures.

### Engine unit tests

-   identical inputs =\> identical normalized events and result;
-   speed order and stable tie-break;
-   damage bounds and HP clamping;
-   legal/illegal actions;
-   effect/cooldown handling if implemented;
-   dead fighter cannot act;
-   round cap and approved tie policy;
-   invalid snapshot rejected;
-   monotonically increasing event sequence;
-   no random/time/model dependency.

### Narration unit tests

-   valid output accepted; malformed JSON rejected;
-   unknown segment/event rejected;
-   length limits enforced;
-   prompt-injection text in character lore treated as data;
-   provider timeout/errors produce fallback;
-   output cannot mutate combat fields;
-   completed narrative reused;
-   concurrent requests cannot duplicate completed segments.

### Integration tests

-   only eligible public Hero/Villain can battle;
-   self-battle rejected;
-   fake client stats ignored/rejected;
-   battle/participants/events commit atomically;
-   repeated idempotency key returns same result;
-   same key with conflicting payload rejected;
-   DB failure never returns false completion;
-   narration failure leaves completed battle intact;
-   public GET does not call engine/LLM;
-   migration works on isolated test DB;
-   existing generation/scoring/alignment/leaderboard contracts
    unchanged.

### Playwright journeys

1.  Open arena and select valid fighters.
2.  Start battle and verify completed result/timeline.
3.  Open share URL.
4.  Refresh and verify same result.
5.  Simulate provider failure and verify fallback.
6.  Verify invalid fighter selection gives useful error.
7.  Check mobile and reduced-motion behavior.

Run targeted browser tests once; investigate concrete failures rather
than repeatedly running the full suite.

### Regression gates

-   Existing Vitest suite, lint, typecheck and production build pass.
-   Relevant existing Playwright tests pass or pre-existing failures are
    documented with evidence.
-   Existing character generation, score, alignment, leaderboard and
    sharing contracts remain unchanged.
-   No production DB or deployment touched without explicit
    authorization.

## 11. Phased delivery

### Phase 0 --- Discovery/design only (current phase)

Inspect repo, report contracts/conflicts and resolve choices. No edits,
package installs, migrations or deployments. **Gate:** explicit owner
approval.

### Phase 1 --- Pure combat engine

Implement versioned rules, deterministic action policy, engine and unit
tests using fixture snapshots. No DB/API/UI/LLM. **Gate:** owner reviews
rules and tests.

### Phase 2 --- Persistence/API

Add additive migration, repository/service, eligibility, snapshots,
atomic persistence and idempotency. Use isolated local test DB. Use
fallback narration only. **Gate:** owner reviews migration, APIs and
integration tests.

### Phase 3 --- UI/share page

Implement fighter selection, timeline, health, reveal and persisted
share page. No real LLM yet. **Gate:** owner review and targeted tests.

### Phase 4 --- LLM narration

Add approved provider adapter, prompt, output validation, limits,
retry/fallback and monitoring. **Gate:** owner reviews provider, prompt,
cost and failure behavior.

### Phase 5 --- Controlled preview

Verify intended environment/database and migration state. Apply
migration only with explicit approval. No production deployment without
authorization. **Gate:** explicit owner authorization.

Do not combine phases into one large change. Stop after each phase and
report.

## 12. Owner decisions required before implementation

Do not silently decide unresolved points.

1.  **Starting HP:** `100 + round(0.5 * Durability)` versus fixed 100
    HP. First verify stat scale.
2.  **Round-limit tie:** deterministic stable tie-breaker (always a
    winner) versus allow draw.
3.  **Narration cadence:** batch several events per call (recommended
    for cost) versus one call per round.
4.  **Provider:** compare current cost, latency, structured output and
    data handling before choosing.
5.  **Share access:** public link versus invited-testers-only access
    control. An unlisted URL is not private.
6.  **Round cap and detailed coefficients:** propose after inspecting
    actual ranges and simulation experiments.
7.  **Narration sync/async:** inspect deployment limits; prefer simple
    synchronous flow if safely within budget, otherwise propose existing
    async facilities. No new infrastructure without approval.

## 13. Acceptance criteria

-   [ ] Exactly one eligible Hero and one eligible Villain selected.
-   [ ] Server loads authoritative data; client cannot override
    stats/alignment.
-   [ ] Same snapshots/rules version yield same combat events/result.
-   [ ] Engine alone determines winner.
-   [ ] Snapshots, participants, events and outcome persist atomically.
-   [ ] Stable share URL renders the same saved result after refresh.
-   [ ] LLM narrates committed events and output is validated.
-   [ ] LLM failure does not invalidate completed battle.
-   [ ] Successful narration is reused; ordinary page views incur no LLM
    call.
-   [ ] Create/narration endpoints are rate-limited and idempotent as
    appropriate.
-   [ ] Existing generation, score, alignment, sharing and leaderboard
    contracts unchanged.
-   [ ] No paid battles, rewards or battle leaderboard.
-   [ ] Migration tested on isolated DB.
-   [ ] Automated checks and their actual results are reported.
-   [ ] No production migration, deploy, commit or push without explicit
    approval.

## 14. Required phase report

``` text
Phase:
Status: COMPLETE / BLOCKED / PARTIAL

Summary:
- ...

Files changed:
- ...

Database:
- Migration created? yes/no
- Database modified? yes/no
- Environment touched? local test only / other (explain)

Checks:
- Tests run:
- Results:
- Lint:
- Typecheck:
- Build:

Compatibility:
- Character generation:
- Scoring/alignment:
- Leaderboards:
- Sharing/persistence:

Risks or unresolved decisions:
- ...

Manual verification:
1. ...
2. ...

Next phase:
- Proposal only; wait for owner approval.
```

## 15. Final agent instruction

Start with **Phase 0 only**. Inspect the current repository and return a
grounded discovery report, actual relevant files/contracts, conflicts
and unresolved decisions. Do not edit or implement until the owner
explicitly approves the design.

The intended product is a deterministic cinematic 1v1
Hero-versus-Villain battle, with LLM narration and persisted shareable
history. Keep it narrow, additive, testable, and compatible with
existing SpinDestiny contracts.
