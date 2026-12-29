-- Adds the "Source / Portal" field to tenders (where the tender was sourced —
-- e.g. Nest, TANePS, Manual). Run once in the Supabase SQL editor, then
-- `prisma generate`.

ALTER TABLE "Tender" ADD COLUMN IF NOT EXISTS "source" TEXT;
