-- Rules version 2 (ADR-026): a third alignment. In its own migration because PostgreSQL
-- can't use a new enum value in the transaction that adds it (the next migration does).
-- Existing rows are unaffected: they stay HERO or VILLAIN.
ALTER TYPE "Alignment" ADD VALUE 'ANTIHERO';
