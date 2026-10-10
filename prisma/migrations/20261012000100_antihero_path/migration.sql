-- The Antihero's choice (ADR-026). Nullable, no backfill: every existing row is valid.
CREATE TYPE "AntiheroPath" AS ENUM ('SAVE', 'DESTROY');

ALTER TABLE "Character" ADD COLUMN "antiheroPath" "AntiheroPath";

-- A path only for Antiheroes.
ALTER TABLE "Character" ADD CONSTRAINT "Character_antihero_path_check"
  CHECK ("antiheroPath" IS NULL OR "alignment" = 'ANTIHERO');

-- A completed (public) Antihero must have chosen a path.
ALTER TABLE "Character" ADD CONSTRAINT "Character_antihero_completed_check"
  CHECK ("alignment" <> 'ANTIHERO' OR "completedAt" IS NULL OR "antiheroPath" IS NOT NULL);
