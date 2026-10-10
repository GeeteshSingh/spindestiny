-- Phase 14 (ADR-033): admin-configurable reel reaction thresholds. Additive: one nullable
-- column; null means the defaults in src/config/reel-reactions.ts.

-- AlterTable
ALTER TABLE "PublishingSettings" ADD COLUMN     "reactionThresholds" JSONB;
