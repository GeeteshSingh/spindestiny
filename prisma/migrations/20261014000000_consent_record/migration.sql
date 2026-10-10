-- Phase 7: minimal consent evidence (policy version, choice, time). New table only.
-- CreateTable
CREATE TABLE "ConsentRecord" (
    "id" UUID NOT NULL,
    "policyVersion" INTEGER NOT NULL,
    "advertising" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConsentRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ConsentRecord_createdAt_idx" ON "ConsentRecord"("createdAt");

