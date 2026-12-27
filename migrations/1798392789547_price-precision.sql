-- Up Migration
ALTER TABLE "assets" ALTER COLUMN "price" TYPE bigint;
UPDATE "assets" SET "price" = "price"::bigint * 1000000;
UPDATE "events"
SET "data" = jsonb_set("data", '{price}', to_jsonb(("data"->>'price')::bigint * 1000000))
WHERE jsonb_typeof("data"->'price') = 'number';
COMMENT ON COLUMN "assets"."price" IS 'Price in USD, integer units of 1e-8 USD';

-- Down Migration
UPDATE "events"
SET "data" = jsonb_set("data", '{price}', to_jsonb(ROUND(("data"->>'price')::numeric / 1000000)::bigint))
WHERE jsonb_typeof("data"->'price') = 'number';
UPDATE "assets" SET "price" = ROUND("price" / 1000000.0);
ALTER TABLE "assets" ALTER COLUMN "price" TYPE integer USING "price"::integer;
COMMENT ON COLUMN "assets"."price" IS 'Price in USD, integer cents (1/100 USD)';
