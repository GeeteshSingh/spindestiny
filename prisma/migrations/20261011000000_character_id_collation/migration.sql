-- Leaderboard ordering contract (ADR-021): "Character"."id" uses the "C" collation so
-- `ORDER BY id` compares bytes, matching JavaScript string comparison for the
-- ASCII-only ids enforced by "Character_id_format_check". Without this, the column
-- inherits the database's default collation, and locale-sensitive collations can
-- order valid ids differently (e.g. Danish sorts "aa…" after "zz…").
-- Prisma cannot express column collations, so this is raw SQL; the migration test
-- verifies the collation and that Prisma reports no drift.
-- Rewrites the primary key and both partial leaderboard indexes, which include "id".
ALTER TABLE "Character" ALTER COLUMN "id" SET DATA TYPE TEXT COLLATE "C";
