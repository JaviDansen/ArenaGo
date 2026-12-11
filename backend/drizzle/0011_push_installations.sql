ALTER TABLE "sessions" ADD CONSTRAINT "uq_sessions_id_user" UNIQUE ("id","user_id");
--> statement-breakpoint
CREATE TABLE "push_installations" (
  "id" uuid PRIMARY KEY NOT NULL,
  "user_id" uuid NOT NULL,
  "session_id" uuid NOT NULL,
  "secret_hash" char(64) NOT NULL,
  "token" text NOT NULL,
  "token_hash" char(64) NOT NULL,
  "platform" varchar(7) NOT NULL,
  "project_id" uuid NOT NULL,
  "revision" bigint NOT NULL,
  "binding_id" uuid NOT NULL,
  "status" varchar(7) NOT NULL,
  "created_at" timestamptz NOT NULL,
  "updated_at" timestamptz NOT NULL,
  CONSTRAINT "ck_push_installations_status" CHECK ("status" IN ('active','revoked')),
  CONSTRAINT "ck_push_installations_platform" CHECK ("platform" IN ('android','ios')),
  CONSTRAINT "ck_push_installations_revision" CHECK ("revision">0 AND "revision"<=9007199254740991),
  CONSTRAINT "ck_push_installations_hashes" CHECK ("secret_hash" ~ '^[0-9a-f]{64}$' AND "token_hash" ~ '^[0-9a-f]{64}$'),
  CONSTRAINT "ck_push_installations_token" CHECK ("token" ~ '^(Expo|Exponent)PushToken\[[A-Za-z0-9_-]+\]$' AND length("token")<=256),
  CONSTRAINT "ck_push_installations_time" CHECK ("updated_at">="created_at"),
  CONSTRAINT "fk_push_installations_user" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id"),
  CONSTRAINT "fk_push_installations_session" FOREIGN KEY ("session_id","user_id") REFERENCES "public"."sessions"("id","user_id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_push_installations_active_user" ON "push_installations" ("user_id") WHERE "status"='active';
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_push_installations_active_token" ON "push_installations" ("token_hash") WHERE "status"='active';
