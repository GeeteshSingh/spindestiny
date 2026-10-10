# SpinDestiny — Operations Runbook

> Status: Phase 0 stub. Completed in Phase 11.

## Sections (to be completed in Phase 11)

- Environment variable rotation
- Database migration procedure
- Rollback procedure
- Backup and restore
- Incident response
- Admin account management
- Log access
- Error monitoring
- Privacy request handling (data access, deletion)
- Ad network configuration
- UPI donation configuration
- Disabling automatic publishing (post-launch reel features)

## Migration notes (recorded as they arise)

### `20261011000000_character_id_collation` on a populated database

`ALTER TABLE "Character" ALTER COLUMN "id" SET DATA TYPE TEXT COLLATE "C"` (ADR-021).

Measured on PostgreSQL 16 with 500,000 rows (local container, 2026-10-11):

| Effect                | Observed                                                                                                                      |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Table heap rewritten? | **No.** `pg_class.relfilenode` of `"Character"` unchanged (text → text, same bytes).                                          |
| Indexes rebuilt?      | **Yes.** Every index containing `id` gets a new relfilenode: `Character_pkey`, `character_board_all`, `character_board_side`. |
| Lock                  | `ACCESS EXCLUSIVE` on `"Character"` for the whole statement: blocks **all** reads and writes, including leaderboards.         |
| Duration              | ~1.15 s for 500k rows on a developer machine. Scales with rows × indexes; measure on a production-sized copy.                 |

Guidance:

- Today the migration runs before launch on an empty table, so none of this matters yet. It is recorded because the same pattern (changing an indexed column's collation or type) will recur.
- On a populated production table: run in a maintenance window, set `lock_timeout` (e.g. `SET lock_timeout = '5s'`) so the migration fails instead of queueing behind long transactions and blocking every later query, and take a backup first.
- There is no online (`CONCURRENTLY`) path for changing a primary key's collation in place. The low-lock alternative is: add a new `C`-collated column, backfill in batches, build new indexes with `CREATE INDEX CONCURRENTLY`, then swap the primary key in a short transaction. Only worth it if the measured lock time on production data is unacceptable.
- Rollback is the reverse `ALTER … COLLATE "default"`, with the same locking cost, and would break the ADR-021 ordering contract. Prefer rolling forward.

### Timestamps (ADR-022)

All timestamp columns are `timestamp(3)` (no time zone) holding **UTC** at millisecond precision. Postgres rounds sub-millisecond input to the nearest millisecond (`.0005` → `.001`), so the application sets `createdAt`/`expiresAt`/`completedAt` itself from a JavaScript `Date` (already millisecond-precise) instead of relying on database `now()`.

Do not write these columns through a raw `pg` client from a server whose process time zone isn't UTC: node-postgres sends a `Date` as local wall-clock time, which a timezone-less column stores verbatim (observed: `00:00:00.123Z` stored as `05:30:00.123` from an IST machine). Prisma always reads and writes these columns as UTC. Application code uses Prisma only; tests that use `pg` directly run with `TZ=UTC`.
