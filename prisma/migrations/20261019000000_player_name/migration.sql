-- Player display name (ADR-036): chosen before the first spin and shown publicly with the
-- character. Nullable, so characters made before this release simply have none.
-- Validation (allowed characters, blocklist) happens in the application; the database
-- enforces the length bound and that no surrounding whitespace is stored.
ALTER TABLE "Character" ADD COLUMN "playerName" TEXT;

ALTER TABLE "Character" ADD CONSTRAINT "Character_player_name_check"
  CHECK ("playerName" IS NULL OR (char_length("playerName") BETWEEN 2 AND 24
    AND "playerName" = btrim("playerName")));
