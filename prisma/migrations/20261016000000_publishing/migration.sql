-- Phase 13 (ADR-032): reel selection and publishing. Additive only: two new tables and
-- two new enums; no existing table or row is changed. Publishing settings are created
-- on first use with safe defaults (APPROVAL_REQUIRED, 1 per day, no auto-render).

-- CreateEnum
CREATE TYPE "PublishingMode" AS ENUM ('MANUAL', 'APPROVAL_REQUIRED', 'AUTO_PUBLISH');

-- CreateEnum
CREATE TYPE "PublicationStatus" AS ENUM ('PENDING_REVIEW', 'APPROVED', 'UPLOAD_PENDING', 'PROCESSING', 'PUBLISHED', 'REJECTED', 'FAILED', 'CANCELLED');

-- CreateTable
CREATE TABLE "PublishingSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "mode" "PublishingMode" NOT NULL DEFAULT 'APPROVAL_REQUIRED',
    "dailyLimit" INTEGER NOT NULL DEFAULT 1,
    "minSelectionScore" INTEGER NOT NULL DEFAULT 40,
    "autoRenderPerDay" INTEGER NOT NULL DEFAULT 0,
    "pausedAt" TIMESTAMP(3),
    "pausedReason" TEXT,
    "credentialsVerifiedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" UUID,

    CONSTRAINT "PublishingSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Publication" (
    "id" UUID NOT NULL,
    "renderId" UUID NOT NULL,
    "characterId" TEXT NOT NULL,
    "status" "PublicationStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "selectionScore" INTEGER NOT NULL,
    "selectionReasons" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "caption" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3),
    "leaseUntil" TIMESTAMP(3),
    "containerId" TEXT,
    "containerAt" TIMESTAMP(3),
    "mediaId" TEXT,
    "permalink" TEXT,
    "lastError" TEXT,
    "approvedById" UUID,
    "approvedAt" TIMESTAMP(3),
    "reviewedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Publication_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Publication_renderId_key" ON "Publication"("renderId");

-- CreateIndex
CREATE INDEX "Publication_status_nextAttemptAt_idx" ON "Publication"("status", "nextAttemptAt");

-- CreateIndex
CREATE UNIQUE INDEX "Publication_character_active_key" ON "Publication"("characterId") WHERE (status = ANY (ARRAY['APPROVED'::"PublicationStatus", 'UPLOAD_PENDING'::"PublicationStatus", 'PROCESSING'::"PublicationStatus", 'PUBLISHED'::"PublicationStatus"]));

-- AddForeignKey
ALTER TABLE "Publication" ADD CONSTRAINT "Publication_renderId_fkey" FOREIGN KEY ("renderId") REFERENCES "ReelRender"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Publication" ADD CONSTRAINT "Publication_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Hand-written (Prisma can't express these; the integration tests check them).

-- Exactly one settings row.
ALTER TABLE "PublishingSettings" ADD CONSTRAINT "PublishingSettings_singleton_check" CHECK ("id" = 1);
ALTER TABLE "PublishingSettings" ADD CONSTRAINT "PublishingSettings_limits_check"
  CHECK ("dailyLimit" BETWEEN 0 AND 25 AND "minSelectionScore" BETWEEN 0 AND 100
    AND "autoRenderPerDay" BETWEEN 0 AND 20);

ALTER TABLE "Publication" ADD CONSTRAINT "Publication_attempts_check" CHECK ("attempts" >= 0);
-- Instagram allows 2,200 characters.
ALTER TABLE "Publication" ADD CONSTRAINT "Publication_caption_check" CHECK (char_length("caption") <= 2200);
-- Published only with a confirmed time; processing only with a container.
ALTER TABLE "Publication" ADD CONSTRAINT "Publication_published_check"
  CHECK ("status" <> 'PUBLISHED' OR "publishedAt" IS NOT NULL);
ALTER TABLE "Publication" ADD CONSTRAINT "Publication_processing_check"
  CHECK ("status" <> 'PROCESSING' OR "containerId" IS NOT NULL);
