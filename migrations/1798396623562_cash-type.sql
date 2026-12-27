-- Up Migration
UPDATE "assets" SET "type" = 'cash' WHERE "type" = 'usd';

-- Down Migration
-- Тип usd удалён из кода, строки назад не возвращаются.
