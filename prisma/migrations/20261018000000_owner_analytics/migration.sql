-- Owner analytics (ADR-035). Additive only: four nullable attribution columns on
-- GenerationSession (existing rows stay NULL) and one aggregate counter table.

-- AlterTable
ALTER TABLE "GenerationSession" ADD COLUMN     "campaign" TEXT,
ADD COLUMN     "country" TEXT,
ADD COLUMN     "medium" TEXT,
ADD COLUMN     "source" TEXT;

-- CreateTable
CREATE TABLE "AnalyticsDaily" (
    "day" DATE NOT NULL,
    "dimension" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,
    "entries" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "AnalyticsDaily_pkey" PRIMARY KEY ("day","dimension","key")
);


-- Hand-written (Prisma can't express these; the integration tests check them).

ALTER TABLE "AnalyticsDaily" ADD CONSTRAINT "AnalyticsDaily_counts_check"
  CHECK ("views" >= 0 AND "entries" >= 0);
ALTER TABLE "AnalyticsDaily" ADD CONSTRAINT "AnalyticsDaily_dimension_check"
  CHECK ("dimension" IN ('total', 'page', 'landing', 'referrer', 'source', 'country', 'device',
    'utm_source', 'utm_medium', 'utm_campaign', 'event'));
ALTER TABLE "AnalyticsDaily" ADD CONSTRAINT "AnalyticsDaily_key_check"
  CHECK (char_length("key") BETWEEN 1 AND 120);
-- Attribution values are short, sanitised tokens; country is ISO 3166-1 alpha-2.
ALTER TABLE "GenerationSession" ADD CONSTRAINT "GenerationSession_attribution_check"
  CHECK ((source IS NULL OR char_length(source) <= 100)
    AND (medium IS NULL OR char_length(medium) <= 40)
    AND (campaign IS NULL OR char_length(campaign) <= 40)
    AND (country IS NULL OR country ~ '^[A-Z]{2}$'));
