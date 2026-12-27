-- Up Migration
CREATE TABLE "portfolio_items" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "portfolio_id" uuid NOT NULL,
  "asset_id" uuid NOT NULL,
  "quantity" numeric(36, 18) NOT NULL,
  "created_at" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "id_portfolio_items_pk" PRIMARY KEY ("id"),
  CONSTRAINT "portfolio_items_quantity_check" CHECK ("quantity" > 0),
  CONSTRAINT "portfolio_items_portfolio_asset_uq" UNIQUE ("portfolio_id", "asset_id"),
  CONSTRAINT "portfolio_items_portfolio_fk" FOREIGN KEY ("portfolio_id")
    REFERENCES "portfolios" ("id") ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT "portfolio_items_asset_fk" FOREIGN KEY ("asset_id")
    REFERENCES "assets" ("id") ON DELETE RESTRICT ON UPDATE RESTRICT
);

CREATE INDEX "portfolio_items_asset_idx" ON "portfolio_items" ("asset_id");

CREATE INDEX "events_payload_idx" ON "events" ("payload_id", "created_at", "id");
CREATE INDEX "events_event_idx" ON "events" ("event", "created_at", "id");

-- Down Migration
DROP INDEX IF EXISTS "events_event_idx";
DROP INDEX IF EXISTS "events_payload_idx";
DROP TABLE IF EXISTS "portfolio_items";
