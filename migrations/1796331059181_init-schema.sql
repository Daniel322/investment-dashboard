-- Up Migration
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE "assets" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "name" varchar(100) NOT NULL,
  "slug" varchar(100) NOT NULL,
  "type" varchar(100) NOT NULL,
  "price" integer NOT NULL,
  "rate" integer NOT NULL,
  "created_at" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "id_assets_pk" PRIMARY KEY ("id")
);

CREATE TABLE "events" (
  "id" bigserial NOT NULL,
  "event" varchar(100) NOT NULL,
  "type" varchar(100) NOT NULL,
  "payload_id" uuid NOT NULL,
  "created_at" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "data" jsonb NOT NULL,
  CONSTRAINT "id_events_pk" PRIMARY KEY ("id")
);

-- Down Migration
DROP TABLE IF EXISTS "events";
DROP TABLE IF EXISTS "assets";
DROP EXTENSION IF EXISTS "uuid-ossp";
