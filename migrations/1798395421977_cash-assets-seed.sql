-- Up Migration
INSERT INTO "assets" ("id", "name", "slug", "type", "price", "rate")
SELECT '1f6c2e4a-7b3d-4e8f-9a21-5c0d7e8f4a61', 'Доллар США', 'usd', 'cash', 100000000, 0
WHERE NOT EXISTS (SELECT 1 FROM "assets" WHERE "type" = 'cash' AND "slug" = 'usd');

INSERT INTO "assets" ("id", "name", "slug", "type", "price", "rate")
SELECT '2a7d3f5b-8c4e-4f9a-8b32-6d1e9f0a5b72', 'Евро', 'eur', 'cash', 0, 0
WHERE NOT EXISTS (SELECT 1 FROM "assets" WHERE "type" = 'cash' AND "slug" = 'eur');

INSERT INTO "assets" ("id", "name", "slug", "type", "price", "rate")
SELECT '3b8e4a6c-9d5f-4a1b-9c43-7e2f0a1b6c83', 'Рубль', 'rub', 'cash', 0, 0
WHERE NOT EXISTS (SELECT 1 FROM "assets" WHERE "type" = 'cash' AND "slug" = 'rub');

-- Down Migration
DELETE FROM "assets"
WHERE "id" IN (
    '1f6c2e4a-7b3d-4e8f-9a21-5c0d7e8f4a61',
    '2a7d3f5b-8c4e-4f9a-8b32-6d1e9f0a5b72',
    '3b8e4a6c-9d5f-4a1b-9c43-7e2f0a1b6c83'
  )
  AND NOT EXISTS (
    SELECT 1 FROM "portfolio_items" WHERE "portfolio_items"."asset_id" = "assets"."id"
  );
