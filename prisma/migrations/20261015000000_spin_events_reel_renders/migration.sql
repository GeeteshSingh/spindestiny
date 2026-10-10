-- Phase 12 (ADR-031): authoritative spin events and reel render jobs. Additive only:
-- two new tables and two new enums; no existing table or row is changed.

-- CreateEnum
CREATE TYPE "SpinEventType" AS ENUM ('GENERATION_STARTED', 'ATTRIBUTE_REVEALED', 'ANTIHERO_PATH_CHOSEN', 'CHARACTER_REVEALED', 'CHARACTER_REACTION_SELECTED', 'VIDEO_RENDER_REQUESTED', 'VIDEO_RENDER_COMPLETED', 'VIDEO_RENDER_FAILED');

-- CreateEnum
CREATE TYPE "ReelRenderStatus" AS ENUM ('QUEUED', 'RENDERING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'EXPIRED');

-- CreateTable
CREATE TABLE "SpinEvent" (
    "id" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "type" "SpinEventType" NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "offsetMs" BIGINT NOT NULL,
    "wheel" TEXT,
    "outcome" JSONB NOT NULL DEFAULT '{}',
    "characterId" TEXT NOT NULL,
    "rulesVersion" INTEGER NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SpinEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReelRender" (
    "id" UUID NOT NULL,
    "characterId" TEXT NOT NULL,
    "templateVersion" INTEGER NOT NULL,
    "status" "ReelRenderStatus" NOT NULL DEFAULT 'QUEUED',
    "script" JSONB NOT NULL,
    "reactionIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "requestCount" INTEGER NOT NULL DEFAULT 1,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 3,
    "leaseUntil" TIMESTAMP(3),
    "storageKey" TEXT,
    "videoUrl" TEXT,
    "sizeBytes" INTEGER,
    "durationMs" INTEGER,
    "failureReason" TEXT,
    "eligible" BOOLEAN NOT NULL DEFAULT false,
    "requestedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "renderedAt" TIMESTAMP(3),
    "expiredAt" TIMESTAMP(3),

    CONSTRAINT "ReelRender_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SpinEvent_characterId_idx" ON "SpinEvent"("characterId");

-- CreateIndex
CREATE UNIQUE INDEX "SpinEvent_sessionId_seq_key" ON "SpinEvent"("sessionId", "seq");

-- CreateIndex
CREATE UNIQUE INDEX "SpinEvent_sessionId_dedupeKey_key" ON "SpinEvent"("sessionId", "dedupeKey");

-- CreateIndex
CREATE INDEX "ReelRender_status_createdAt_idx" ON "ReelRender"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ReelRender_characterId_templateVersion_key" ON "ReelRender"("characterId", "templateVersion");

-- AddForeignKey
ALTER TABLE "SpinEvent" ADD CONSTRAINT "SpinEvent_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "GenerationSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReelRender" ADD CONSTRAINT "ReelRender_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Hand-written (Prisma can't express these; the migration test checks they exist).

ALTER TABLE "SpinEvent" ADD CONSTRAINT "SpinEvent_seq_check" CHECK ("seq" >= 1);
ALTER TABLE "SpinEvent" ADD CONSTRAINT "SpinEvent_offset_check" CHECK ("offsetMs" >= 0);
ALTER TABLE "SpinEvent" ADD CONSTRAINT "SpinEvent_version_check" CHECK ("version" >= 1);

-- Events are facts: they can't be edited. Deleting stays possible so a session's events
-- go with it under the retention policy (FK cascade).
CREATE FUNCTION "spin_event_immutable"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'SpinEvent rows are immutable';
END;
$$;

CREATE TRIGGER "SpinEvent_immutable"
  BEFORE UPDATE ON "SpinEvent"
  FOR EACH ROW EXECUTE FUNCTION "spin_event_immutable"();

ALTER TABLE "ReelRender" ADD CONSTRAINT "ReelRender_attempts_check"
  CHECK ("attempts" >= 0 AND "maxAttempts" BETWEEN 1 AND 10 AND "requestCount" >= 1);
ALTER TABLE "ReelRender" ADD CONSTRAINT "ReelRender_sizes_check"
  CHECK (("sizeBytes" IS NULL OR "sizeBytes" >= 0) AND ("durationMs" IS NULL OR "durationMs" >= 0));
-- A rendering job always has a lease, so a crashed worker's job can be taken over.
ALTER TABLE "ReelRender" ADD CONSTRAINT "ReelRender_lease_check"
  CHECK ("status" <> 'RENDERING' OR "leaseUntil" IS NOT NULL);
-- A finished render always records where the file is and what it is.
ALTER TABLE "ReelRender" ADD CONSTRAINT "ReelRender_succeeded_check"
  CHECK ("status" <> 'SUCCEEDED' OR ("storageKey" IS NOT NULL AND "videoUrl" IS NOT NULL
    AND "sizeBytes" IS NOT NULL AND "durationMs" IS NOT NULL AND "renderedAt" IS NOT NULL));
-- Only a finished render can be published.
ALTER TABLE "ReelRender" ADD CONSTRAINT "ReelRender_eligible_check"
  CHECK (NOT "eligible" OR "status" = 'SUCCEEDED');
