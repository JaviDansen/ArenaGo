ALTER TABLE "totp_activation_tokens"
  ADD COLUMN "purpose" varchar(20) DEFAULT 'bootstrap' NOT NULL,
  ADD COLUMN "admin_grant_id" uuid,
  ADD COLUMN "challenge_jti" uuid;
--> statement-breakpoint
ALTER TABLE "totp_activation_tokens"
  ADD CONSTRAINT "fk_totp_activation_tokens_admin_grant" FOREIGN KEY ("admin_grant_id") REFERENCES "public"."user_roles"("id"),
  ADD CONSTRAINT "fk_totp_activation_tokens_challenge" FOREIGN KEY ("challenge_jti") REFERENCES "public"."admin_2fa_challenges"("jti"),
  ADD CONSTRAINT "ck_totp_activation_tokens_purpose" CHECK (
    ("purpose" = 'bootstrap' AND "admin_grant_id" IS NULL AND "challenge_jti" IS NULL)
    OR ("purpose" = 'admin_enrollment' AND "admin_grant_id" IS NOT NULL
        AND ("used_at" IS NULL OR ("challenge_jti" IS NOT NULL AND "revoked_at" IS NULL)))
  );
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_totp_activation_tokens_pending_enrollment"
  ON "totp_activation_tokens" ("user_id")
  WHERE "purpose" = 'admin_enrollment' AND "used_at" IS NULL AND "revoked_at" IS NULL;
