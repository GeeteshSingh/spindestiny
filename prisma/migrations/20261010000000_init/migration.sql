-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Alignment" AS ENUM ('HERO', 'VILLAIN');

-- CreateEnum
CREATE TYPE "Rarity" AS ENUM ('COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY');

-- CreateEnum
CREATE TYPE "SessionStatus" AS ENUM ('OPEN', 'COMPLETED', 'EXPIRED');

-- CreateTable
CREATE TABLE "GenerationSession" (
    "id" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "idempotencyKey" TEXT,
    "status" "SessionStatus" NOT NULL DEFAULT 'OPEN',
    "revealed" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "GenerationSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Character" (
    "id" TEXT NOT NULL,
    "sessionId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "alignment" "Alignment" NOT NULL,
    "strength" INTEGER NOT NULL,
    "speed" INTEGER NOT NULL,
    "intelligence" INTEGER NOT NULL,
    "durability" INTEGER NOT NULL,
    "stamina" INTEGER NOT NULL,
    "luck" INTEGER NOT NULL,
    "powerId" TEXT NOT NULL,
    "abilityId" TEXT NOT NULL,
    "weaponId" TEXT NOT NULL,
    "companionId" TEXT NOT NULL,
    "statTotal" INTEGER NOT NULL,
    "traitBonus" INTEGER NOT NULL,
    "score" INTEGER NOT NULL,
    "rarity" "Rarity" NOT NULL,
    "rulesVersion" INTEGER NOT NULL,
    "rulesHash" TEXT NOT NULL,
    "season" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "hiddenAt" TIMESTAMP(3),

    CONSTRAINT "Character_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GenerationSession_tokenHash_key" ON "GenerationSession"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "GenerationSession_idempotencyKey_key" ON "GenerationSession"("idempotencyKey");

-- CreateIndex
CREATE INDEX "GenerationSession_status_expiresAt_idx" ON "GenerationSession"("status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Character_sessionId_key" ON "Character"("sessionId");

-- CreateIndex
CREATE INDEX "character_board_all" ON "Character"("season", "score" DESC, "createdAt", "id") WHERE ("completedAt" IS NOT NULL AND "hiddenAt" IS NULL);

-- CreateIndex
CREATE INDEX "character_board_side" ON "Character"("season", "alignment", "score" DESC, "createdAt", "id") WHERE ("completedAt" IS NOT NULL AND "hiddenAt" IS NULL);

-- AddForeignKey
ALTER TABLE "Character" ADD CONSTRAINT "Character_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "GenerationSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- CHECK constraints (hand-written; Prisma does not model them).
-- Defence in depth behind the generation engine. Rules: docs/GAME_RULES.md.
-- ---------------------------------------------------------------------------

-- Public ids: 12 lowercase base36 characters, so SQL and JS order ids identically.
ALTER TABLE "Character" ADD CONSTRAINT "Character_id_format_check"
  CHECK ("id" ~ '^[0-9a-z]{12}$');

ALTER TABLE "Character" ADD CONSTRAINT "Character_stats_range_check" CHECK (
  "strength" BETWEEN 1 AND 100 AND "speed" BETWEEN 1 AND 100 AND
  "intelligence" BETWEEN 1 AND 100 AND "durability" BETWEEN 1 AND 100 AND
  "stamina" BETWEEN 1 AND 100 AND "luck" BETWEEN 1 AND 100
);

ALTER TABLE "Character" ADD CONSTRAINT "Character_stat_total_check" CHECK (
  "statTotal" = "strength" + "speed" + "intelligence" + "durability" + "stamina" + "luck"
);

ALTER TABLE "Character" ADD CONSTRAINT "Character_trait_bonus_check"
  CHECK ("traitBonus" BETWEEN 0 AND 80);

ALTER TABLE "Character" ADD CONSTRAINT "Character_score_check"
  CHECK ("score" = "statTotal" + "traitBonus" AND "score" BETWEEN 6 AND 680);

-- Rules v1: rarity is derived from score (310 / 350 / 400 / 440).
ALTER TABLE "Character" ADD CONSTRAINT "Character_rarity_v1_check" CHECK (
  "rulesVersion" <> 1 OR "rarity" = (
    CASE
      WHEN "score" >= 440 THEN 'LEGENDARY'
      WHEN "score" >= 400 THEN 'EPIC'
      WHEN "score" >= 350 THEN 'RARE'
      WHEN "score" >= 310 THEN 'UNCOMMON'
      ELSE 'COMMON'
    END
  )::"Rarity"
);

ALTER TABLE "Character" ADD CONSTRAINT "Character_versions_check"
  CHECK ("rulesVersion" >= 1 AND "season" >= 1);

ALTER TABLE "Character" ADD CONSTRAINT "Character_completed_after_created_check"
  CHECK ("completedAt" IS NULL OR "completedAt" >= "createdAt");

ALTER TABLE "GenerationSession" ADD CONSTRAINT "GenerationSession_expiry_check"
  CHECK ("expiresAt" > "createdAt");
