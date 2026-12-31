-- Up Migration
ALTER TABLE "portfolios"
  ADD COLUMN "position_source" varchar(20),
  ADD COLUMN "account_id" varchar(100),
  ADD COLUMN "auto_add" boolean NOT NULL DEFAULT true,
  ADD COLUMN "auto_delete" boolean NOT NULL DEFAULT false;

ALTER TABLE "portfolios"
  ADD CONSTRAINT "portfolios_position_source_check" CHECK (
    ("position_source" IS NULL AND "account_id" IS NULL)
    OR ("position_source" = 'bybit' AND "account_id" IS NULL)
    OR ("position_source" = 'tinvest' AND "account_id" IS NOT NULL)
  );

-- Down Migration
ALTER TABLE "portfolios"
  DROP CONSTRAINT IF EXISTS "portfolios_position_source_check";
ALTER TABLE "portfolios"
  DROP COLUMN IF EXISTS "auto_delete",
  DROP COLUMN IF EXISTS "auto_add",
  DROP COLUMN IF EXISTS "account_id",
  DROP COLUMN IF EXISTS "position_source";
