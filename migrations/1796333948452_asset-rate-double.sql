-- Up Migration
ALTER TABLE "assets" ALTER COLUMN "rate" TYPE double precision;

COMMENT ON COLUMN "assets"."price" IS 'Price in USD, integer cents (1/100 USD)';

COMMENT ON COLUMN "assets"."rate" IS 'Rate, percent with a decimal fraction (e.g. 7.25)';

-- Down Migration
COMMENT ON COLUMN "assets"."rate" IS NULL;

COMMENT ON COLUMN "assets"."price" IS NULL;

ALTER TABLE "assets" ALTER COLUMN "rate" TYPE integer USING ROUND("rate");
