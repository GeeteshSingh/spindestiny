-- CreateEnum
CREATE TYPE "BattleCombatStatus" AS ENUM ('COMPLETED');

-- CreateEnum
CREATE TYPE "BattleNarrationStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "Battle" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "publicId" TEXT NOT NULL,
    "idempotencyKey" TEXT,
    "combatStatus" "BattleCombatStatus" NOT NULL DEFAULT 'COMPLETED',
    "narrationStatus" "BattleNarrationStatus" NOT NULL DEFAULT 'PENDING',
    "rulesVersion" TEXT NOT NULL DEFAULT 'battle-v1',
    "winnerSide" "Alignment" NOT NULL,
    "winnerCharId" TEXT NOT NULL,
    "victoryReason" TEXT NOT NULL,
    "roundCount" INTEGER NOT NULL,
    "eventCount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Battle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BattleParticipant" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "battleId" UUID NOT NULL,
    "characterId" TEXT NOT NULL,
    "side" "Alignment" NOT NULL,
    "characterSnapshot" JSONB NOT NULL,
    "startingHealth" INTEGER NOT NULL,
    "finalHealth" INTEGER NOT NULL,
    "isWinner" BOOLEAN NOT NULL,

    CONSTRAINT "BattleParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BattleEvent" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "battleId" UUID NOT NULL,
    "sequence" INTEGER NOT NULL,
    "round" INTEGER NOT NULL,
    "eventType" TEXT NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "BattleEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BattleNarrative" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "battleId" UUID NOT NULL,
    "segmentKey" TEXT NOT NULL,
    "narration" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "tokenCount" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BattleNarrative_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Battle_publicId_key" ON "Battle"("publicId");

-- CreateIndex
CREATE UNIQUE INDEX "Battle_idempotencyKey_key" ON "Battle"("idempotencyKey");

-- CreateIndex
CREATE INDEX "Battle_createdAt_idx" ON "Battle"("createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "BattleParticipant_battleId_side_key" ON "BattleParticipant"("battleId", "side");

-- CreateIndex
CREATE UNIQUE INDEX "BattleParticipant_battleId_characterId_key" ON "BattleParticipant"("battleId", "characterId");

-- CreateIndex
CREATE UNIQUE INDEX "BattleEvent_battleId_sequence_key" ON "BattleEvent"("battleId", "sequence");

-- CreateIndex
CREATE INDEX "BattleEvent_battleId_round_idx" ON "BattleEvent"("battleId", "round");

-- CreateIndex
CREATE UNIQUE INDEX "BattleNarrative_battleId_segmentKey_key" ON "BattleNarrative"("battleId", "segmentKey");

-- AddForeignKey
ALTER TABLE "BattleParticipant" ADD CONSTRAINT "BattleParticipant_battleId_fkey" FOREIGN KEY ("battleId") REFERENCES "Battle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BattleParticipant" ADD CONSTRAINT "BattleParticipant_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BattleEvent" ADD CONSTRAINT "BattleEvent_battleId_fkey" FOREIGN KEY ("battleId") REFERENCES "Battle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BattleNarrative" ADD CONSTRAINT "BattleNarrative_battleId_fkey" FOREIGN KEY ("battleId") REFERENCES "Battle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddCheckConstraints
ALTER TABLE "Battle" ADD CONSTRAINT "Battle_publicId_format_check"
    CHECK ("publicId" ~ '^[0-9a-z]{12}$');

ALTER TABLE "Battle" ADD CONSTRAINT "Battle_rounds_check"
    CHECK ("roundCount" BETWEEN 1 AND 20);

ALTER TABLE "BattleEvent" ADD CONSTRAINT "BattleEvent_sequence_positive_check"
    CHECK ("sequence" > 0);

ALTER TABLE "BattleEvent" ADD CONSTRAINT "BattleEvent_round_check"
    CHECK ("round" BETWEEN 1 AND 20);
