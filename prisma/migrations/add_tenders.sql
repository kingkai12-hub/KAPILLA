-- Tender tracker: tenders KAPILLA applied for, plus their (admin-managed)
-- categories. Run this once in the Supabase SQL editor, then `prisma generate`.

-- Per-user permission: who may log / edit tenders.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "canManageTenders" BOOLEAN NOT NULL DEFAULT false;

-- Tender categories (admin-managed list; reports group on these).
CREATE TABLE IF NOT EXISTS "TenderCategory" (
  "id"        TEXT NOT NULL PRIMARY KEY,
  "name"      TEXT NOT NULL UNIQUE,
  "slug"      TEXT NOT NULL UNIQUE,
  "isActive"  BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- One row per tender application.
CREATE TABLE IF NOT EXISTS "Tender" (
  "id"            TEXT NOT NULL PRIMARY KEY,
  "title"         TEXT NOT NULL,
  "entity"        TEXT NOT NULL,
  "referenceNo"   TEXT,
  "categoryId"    TEXT,
  "publishedDate" TIMESTAMP,
  "deadline"      TIMESTAMP,
  "submittedDate" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "bidValue"      DOUBLE PRECISION,
  "currency"      TEXT NOT NULL DEFAULT 'TZS',
  "status"        TEXT NOT NULL DEFAULT 'SUBMITTED', -- SUBMITTED, SHORTLISTED, WON, LOST, CANCELLED
  "awardedTo"     TEXT,
  "resultDate"    TIMESTAMP,
  "notes"         TEXT,
  "createdById"   TEXT NOT NULL,
  "createdAt"     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Tender_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "TenderCategory"("id"),
  CONSTRAINT "Tender_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id")
);

CREATE INDEX IF NOT EXISTS "Tender_categoryId_idx" ON "Tender"("categoryId");
CREATE INDEX IF NOT EXISTS "Tender_submittedDate_idx" ON "Tender"("submittedDate");
CREATE INDEX IF NOT EXISTS "Tender_status_idx" ON "Tender"("status");

-- Starter categories (mirror KAPILLA's service lines). Safe to re-run.
INSERT INTO "TenderCategory" ("id", "name", "slug", "isActive") VALUES
  (gen_random_uuid()::text, 'Transportation & Logistics', 'transportation-logistics', true),
  (gen_random_uuid()::text, 'General Supply', 'general-supply', true),
  (gen_random_uuid()::text, 'Construction & Civil Works', 'construction-civil-works', true),
  (gen_random_uuid()::text, 'Building Materials', 'building-materials', true),
  (gen_random_uuid()::text, 'Electrical & Electronics', 'electrical-electronics', true),
  (gen_random_uuid()::text, 'ICT & Office Equipment', 'ict-office-equipment', true),
  (gen_random_uuid()::text, 'Stationery & Printing', 'stationery-printing', true),
  (gen_random_uuid()::text, 'Cleaning & Sanitation', 'cleaning-sanitation', true),
  (gen_random_uuid()::text, 'Catering & Hospitality', 'catering-hospitality', true),
  (gen_random_uuid()::text, 'Fuel & Lubricants', 'fuel-lubricants', true),
  (gen_random_uuid()::text, 'Medical Supplies', 'medical-supplies', true),
  (gen_random_uuid()::text, 'Agricultural Supplies', 'agricultural-supplies', true),
  (gen_random_uuid()::text, 'Consultancy Services', 'consultancy-services', true),
  (gen_random_uuid()::text, 'Security Services', 'security-services', true),
  (gen_random_uuid()::text, 'Motor Vehicle Repair & Maintenance', 'motor-vehicle-repair', true),
  (gen_random_uuid()::text, 'Other', 'other', true)
ON CONFLICT ("slug") DO NOTHING;
