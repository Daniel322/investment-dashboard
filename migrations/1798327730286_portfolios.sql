-- Up Migration
CREATE TABLE "portfolios" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "name" varchar(100) NOT NULL,
  "parent_id" uuid NULL,
  "created_at" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "id_portfolios_pk" PRIMARY KEY ("id"),
  CONSTRAINT "portfolios_parent_check" CHECK ("parent_id" IS NULL OR "parent_id" <> "id"),
  CONSTRAINT "portfolios_parent_fk" FOREIGN KEY ("parent_id")
    REFERENCES "portfolios" ("id") ON DELETE RESTRICT ON UPDATE RESTRICT
);

CREATE INDEX "portfolios_parent_idx" ON "portfolios" ("parent_id", "created_at", "id");

COMMENT ON COLUMN "portfolios"."parent_id" IS 'Parent balance; NULL for a root';

-- Down Migration
DROP TABLE IF EXISTS "portfolios";
