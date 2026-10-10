# SpinDestiny — Data Model

> Status: **implemented in Phase 2** (`prisma/schema.prisma`,
> `prisma/migrations/20261010000000_init`). Tables exist; no application code writes to
> them until Phase 3. Rules: `docs/GAME_RULES.md`.
>
> **Approved decisions** (owner, 2026-10-10): leaderboard order `score DESC, createdAt ASC, id ASC`;
> only completed, non-hidden characters are public; 7-day resumption window; abandoned-session
> data deleted 30 days after expiry. Schema details below are implementation choices within that scope (ADR-020).

Only models with a current purpose are introduced. Admin, consent, moderation reports,
audit events and the reel event log (`SpinEvent`) are added in their own phases.

## Phase 2 models

Phase 2 creates these tables and constraints. Phase 3 adds the code that writes to
them (sessions, reveals, completion, expiry, cleanup). Phase 2 code never touches the
database at runtime.

```prisma
enum Alignment     { HERO VILLAIN }
enum Rarity        { COMMON UNCOMMON RARE EPIC LEGENDARY }
enum SessionStatus { OPEN COMPLETED EXPIRED }

model GenerationSession {
  id             String        @id @default(uuid()) @db.Uuid
  tokenHash      String        @unique            // SHA-256 of the cookie token; raw token never stored
  idempotencyKey String?       @unique            // client-supplied key for "start session"
  status         SessionStatus @default(OPEN)
  revealed       String[]                         // wheel ids revealed so far
  createdAt      DateTime      @default(now())
  expiresAt      DateTime                         // createdAt + 7 days (approved)
  completedAt    DateTime?
  character      Character?

  @@index([status, expiresAt])                    // expiry sweep
}

model Character {
  id           String    @id                      // public id: 12 lowercase base36 chars from crypto (Phase 3)
  sessionId    String    @unique @db.Uuid         // exactly one character per session
  session      GenerationSession @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  name         String
  alignment    Alignment
  strength     Int
  speed        Int
  intelligence Int
  durability   Int
  stamina      Int
  luck         Int
  powerId      String                             // option ids, not display labels
  abilityId    String
  weaponId     String
  companionId  String
  statTotal    Int
  traitBonus   Int
  score        Int
  rarity       Rarity
  rulesVersion Int
  rulesHash    String
  season       Int       @default(1)
  createdAt    DateTime  @default(now())          // when results were generated; leaderboard tie-break
  completedAt  DateTime?                          // null until all wheels revealed; null = never public
  hiddenAt     DateTime?                          // moderation (Phase 6)
}
```

## Database-level guards (`CHECK` constraints, raw SQL appended to the migration)

Prisma does not model `CHECK` constraints and does not try to drop them; the drift check below confirms this.

Defence in depth behind the application checks:

- `CHECK` each stat `BETWEEN 1 AND 100`
- `CHECK (statTotal = strength + speed + intelligence + durability + stamina + luck)`
- `CHECK (traitBonus BETWEEN 0 AND 80)`, `CHECK (score = statTotal + traitBonus)`, `CHECK (score BETWEEN 6 AND 680)`
- `CHECK` that `rarity` matches the version 1 thresholds for `score` when `rulesVersion = 1`

## Leaderboard indexes (partial)

Declared in `schema.prisma` with Prisma's `partialIndexes` preview feature
(`@@index([...], where: raw("..."), map: "...")`), so Prisma knows about them and
`migrate diff` reports no drift. Only completed, visible characters are indexed:

```sql
CREATE INDEX character_board_all ON "Character" (season, score DESC, "createdAt" ASC, id ASC)
  WHERE "completedAt" IS NOT NULL AND "hiddenAt" IS NULL;
CREATE INDEX character_board_side ON "Character" (season, alignment, score DESC, "createdAt" ASC, id ASC)
  WHERE "completedAt" IS NOT NULL AND "hiddenAt" IS NULL;
```

`completedAt` only filters which rows are public; it never affects order.

### Ids and ordering consistency

Public ids are exactly 12 characters from `[0-9a-z]` (enforced by a `CHECK`). The id format
alone does **not** guarantee that Postgres and JavaScript agree: a column inherits the
database's default collation, and locale-sensitive collations reorder valid ids (Danish ICU
sorts `aa…` after `zz…`). So `"Character"."id"` is declared `COLLATE "C"` (migration
`20261011000000_character_id_collation`, raw SQL because Prisma cannot express collations).
Byte order on ASCII ids equals JavaScript code-unit order, whatever the database default.
The primary key and both leaderboard indexes inherit the collation. Queries must not add a
`COLLATE` override. Full contract and keyset predicate: ADR-021.

### Applying the collation migration to a populated table

Does not rewrite the table, but rebuilds the primary key and both leaderboard indexes under an
`ACCESS EXCLUSIVE` lock (~1.15 s per 500k rows measured locally). Procedure and alternatives:
`OPERATIONS_RUNBOOK.md`.

### Timestamps

`timestamp(3)`, UTC, millisecond precision, set by the application (ADR-022).

### Verification

The migration test creates a throwaway database, runs `prisma migrate deploy`, checks the
indexes and constraints, checks the id collation contract on a database whose default
collation is deliberately locale-sensitive (Danish ICU), runs `prisma migrate diff --config prisma/config.ts
--from-migrations prisma/migrations --to-schema prisma/schema.prisma --exit-code`
(must report no difference), and drops the database.

Pagination is keyset on `(score, createdAt, id)`, never `OFFSET` over the whole table.

## Retention (approved policy, implementation in Phase 3)

| Data                                   | Kept until                                         |
| -------------------------------------- | -------------------------------------------------- |
| Open session + unfinished character    | 7 days after start (`expiresAt`), then EXPIRED     |
| Expired session + unfinished character | Deleted 30 days after `expiresAt`                  |
| Completed character                    | Indefinitely while published (moderation can hide) |

A scheduled cleanup job deletes expired sessions past the 30-day window; the `Character`
row is removed by `onDelete: Cascade`. The exact job mechanism is a Phase 3 proposal.

## Later phases

| Model              | Phase | Purpose                                   |
| ------------------ | ----- | ----------------------------------------- |
| `AdminUser`        | 6     | Admin authentication                      |
| `AuditEvent`       | 6     | Insert-only log of admin actions          |
| `ModerationReport` | 6     | Reports on characters                     |
| `ConsentRecord`    | 7     | Consent choices with policy version       |
| `SpinEvent`        | 12    | Ordered event log for reel reconstruction |
