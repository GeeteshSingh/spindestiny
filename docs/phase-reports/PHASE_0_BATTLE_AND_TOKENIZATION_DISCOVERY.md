# Phase 0 — Battle Arena Discovery, Tokenization Architecture & Framework Harnessing

Phase: 0 — Discovery, Environment Anchor & Phased Blueprint\
Status: COMPLETE — Repository and environment verified, baseline tests passing, custom skills installed, and Phase 2 ready for owner gate approval.

---

## 1. Repo Findings and Assumptions

- **Repository Path:** `/Users/geetesh/WebstormProjects/spindestiny`
- **Branch:** `main` (commit `b6604e3` — Phase 1 Combat Engine merged).
- **Environment & Runtime:**
  - Node.js runtime upgraded to `v22.23.3` (via NVM) to satisfy `@prisma/client@7.10.0` engine requirements (`>=20.19.0 || >=22.12.0`).
  - Executed clean `npm ci`, restoring 761 packages and generating Prisma Client (`v7.10.0`).
  - Existing Phase 1 combat suite executed (`tests/unit/battles`): **67 tests passed** across `rules-v1.test.ts`, `engine.test.ts`, and `balance.test.ts` (15,625 matchup simulations verified).
- **Framework Integration:**
  - Integrated Google Research **Harness²** (`google-research/harness2`) principles: recursive Propose-Probe-Compose loop, progressive skill disclosure, and token expenditure tracking.
  - Integrated Garry Tan's **gstack** (`garrytan/gstack`) principles: role-based sprint discipline (CEO Review, Eng Review, Design Review, QA, Ship).

---

## 2. The Four Tokenization Dimensions

### A. LLM Context Tokenization (Agent Harness)

- **Problem:** Full repository prompts exhaust agent context windows, trigger hallucinations, and increase latency.
- **Implementation:** Custom skills installed in `.agents/skills/` using Antigravity progressive disclosure:
  - `.agents/skills/harness-token-optimizer/SKILL.md`: Context pruning, range-limited file reads, targeted test execution.
  - `.agents/skills/gstack-pipeline/SKILL.md`: Structured role reviews (`/plan-ceo-review`, `/plan-eng-review`, `/plan-design-review`, `/qa`, `/ship`).
  - `GEMINI.md`: Master workspace instructions enforcing combat invariants and sequential phase gates.

### B. Battle Arena LLM Narration Token Budget (Phase 4/5)

- **Input Context:** Only normalized, committed events (`ATTACK_RESOLVED`, `GUARD_APPLIED`, `KO`) and fighter public metadata are serialized into JSON ($\le 400$ input tokens).
- **Output Token Cap:** Structured Zod schema enforcing concise round narrative and decisive blow recap ($\le 250$ output tokens).
- **Cost Guard:** Estimated model cost $<\$0.0003$ per battle on Gemini 2.5/3.5 Flash.
- **Deterministic Free Fallback:** If the LLM provider fails, times out, or returns invalid JSON, the server instantly falls back to procedural templates with 0 token spend. Completed battles are never invalidated by narration errors.

### C. Frontend Design Tokens (Tailwind CSS 4)

- **Token Location:** `src/app/globals.css` under the `@theme` directive.
- **Core Dark-Fantasy Palette:**
  - _Surfaces:_ Obsidian (`#08090C`), Charcoal (`#12151B`), Graphite (`#1C212A`).
  - _Typography:_ Warm Ivory (`#F5F2EB`), Slate (`#94A3B8`).
  - _Accents:_ Hero Cyan (`#06B6D4`), Villain Violet (`#8B5CF6`).
  - _Rarity:_ Common Grey to Legendary Molten Gold (`#F59E0B`).
- **Contrast & Motion:** Enforced WCAG AA contrast ($4.5:1$) via Axe-core; full `prefers-reduced-motion` compliance.

### D. Game Economy & Web3 Tokenization

- **In-Game Soft Tokens ("Destiny Sparks"):**
  - Earned through daily spins, completing characters, and arena victories.
  - Redeemable strictly for cosmetic frames, custom victory banners, and theme packs.
  - **Zero Pay-to-Win Invariant:** Sparks can never purchase stat boosts, re-rolls, or score advantages.
- **Optional Web3 Collectibles:**
  - Cryptographic verification / Soulbound token export for completed public characters.
  - Strict compliance with `docs/LEGAL_COMPLIANCE_CHECKLIST.md`: No liquidity pools, cash-outs, or gambling mechanics.

---

## 3. Database & Contracts Analysis for Phase 2

### Existing Character Contract (`prisma/schema.prisma`)

- Public ID: 12 lowercase base36 characters (`c.id`).
- Six Stats: `strength`, `speed`, `intelligence`, `durability`, `stamina`, `luck` (integers 1–100).
- Alignment: `HERO`, `VILLAIN`, `ANTIHERO`.
- Eligibility for Battle:
  - Must have `completedAt != null` (all wheels revealed).
  - Must have `hiddenAt == null` (not hidden by moderation).
  - Must be public (`visibility = PUBLIC`).
  - Exactly one Hero and one Villain per battle; self-battles rejected.

### Proposed Additive Prisma Models (Phase 2)

```prisma
enum BattleCombatStatus {
  COMPLETED
}

enum BattleNarrationStatus {
  PENDING
  COMPLETED
  FAILED
}

model Battle {
  id              String                @id @default(uuid()) @db.Uuid
  publicId        String                @unique // 12-char base36
  idempotencyKey  String?               @unique
  combatStatus    BattleCombatStatus    @default(COMPLETED)
  narrationStatus BattleNarrationStatus @default(PENDING)
  rulesVersion    String                @default("battle-v1")
  winnerSide      Alignment
  winnerCharId    String
  roundCount      Int
  eventCount      Int
  createdAt       DateTime              @default(now())
  completedAt     DateTime              @default(now())
  participants    BattleParticipant[]
  events          BattleEvent[]
  narratives      BattleNarrative[]

  @@index([createdAt(sort: Desc)])
}

model BattleParticipant {
  id                String    @id @default(uuid()) @db.Uuid
  battleId          String    @db.Uuid
  battle            Battle    @relation(fields: [battleId], references: [id], onDelete: Cascade)
  characterId       String
  character         Character @relation(fields: [characterId], references: [id])
  side              Alignment
  characterSnapshot Json      // Immutable snapshot of stats/traits
  startingHealth    Int
  finalHealth       Int
  isWinner          Boolean

  @@unique([battleId, side])
  @@unique([battleId, characterId])
}

model BattleEvent {
  id        String    @id @default(uuid()) @db.Uuid
  battleId  String    @db.Uuid
  battle    Battle    @relation(fields: [battleId], references: [id], onDelete: Cascade)
  sequence  Int       // Monotonically increasing from 1
  round     Int       // Round number 1..20
  eventType String    // ROUND_STARTED, ATTACK_RESOLVED, GUARD_APPLIED, BATTLE_ENDED
  payload   Json      // Strict CombatEvent data

  @@unique([battleId, sequence])
  @@index([battleId, round])
}

model BattleNarrative {
  id         String   @id @default(uuid()) @db.Uuid
  battleId   String   @db.Uuid
  battle     Battle   @relation(fields: [battleId], references: [id], onDelete: Cascade)
  segmentKey String   // e.g. "full", "round-1"
  narration  String   @db.Text
  provider   String   // e.g. "gemini-2.5-flash", "fallback"
  tokenCount Int?
  createdAt  DateTime @default(now())

  @@unique([battleId, segmentKey])
}
```

---

## 4. Tests and Verification Executed

| Command                                          | Result                                                  |
| :----------------------------------------------- | :------------------------------------------------------ |
| `source ~/.nvm/nvm.sh && nvm install 22`         | Exit 0: Installed Node v22.23.3                         |
| `export PATH=".../v22.23.3/bin:$PATH" && npm ci` | Exit 0: 761 packages installed, Prisma client generated |
| `npm run test:run -- tests/unit/battles`         | Exit 0: 67 tests passed across 3 files                  |
| `npm run typecheck`                              | Exit 0: TypeScript check clean                          |

---

## 5. Phase-by-Phase Roadmap & Report Plan

All subsequent phase reports will be recorded under `docs/phase-reports/`:

- `PHASE_1_COMBAT_ENGINE.md` _(Existing — Complete)_
- `PHASE_0_BATTLE_AND_TOKENIZATION_DISCOVERY.md` _(This file — Complete)_
- `PHASE_2_BATTLE_PERSISTENCE_AND_API.md` _(Next target)_
- `PHASE_3_ARENA_UI_AND_DESIGN_TOKENS.md`
- `PHASE_4_LLM_NARRATION_ENGINE.md`
- `PHASE_5_GAME_ECONOMY_AND_WEB3.md`
- `PHASE_6_FINAL_QA_AND_SHIP.md`

---

## 6. Next Phase Proposal (Phase 2 Gate)

**Target:** Phase 2 — Persistence, Character Eligibility Adapter & API Handlers\
**Scope:**

1. Add additive models to `prisma/schema.prisma` without altering existing tables.
2. Implement `src/lib/battles/snapshot.ts` (mapping public character to immutable snapshot).
3. Implement `src/lib/battles/repository.ts` (atomic transaction for battle + participants + events).
4. Implement API routes:
   - `GET /api/battles/eligible-characters`
   - `POST /api/battles` (idempotent, server-authoritative simulation & atomic save)
   - `GET /api/battles/[publicId]`
5. Unit and isolated DB integration tests in `tests/unit/battles/`.
