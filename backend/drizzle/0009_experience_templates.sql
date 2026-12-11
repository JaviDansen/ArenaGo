CREATE TABLE "experience_templates" (
  "id" uuid PRIMARY KEY NOT NULL,
  "name" varchar(160) NOT NULL,
  "description" varchar(200),
  "icon_key" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  "archived_at" timestamp with time zone,
  CONSTRAINT "ck_experience_templates_name" CHECK (char_length("name") > 0 AND
    "name" COLLATE pg_catalog."C" = btrim("name", U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF') AND
    "name" COLLATE pg_catalog."C" !~ '[[:cntrl:]]'),
  CONSTRAINT "ck_experience_templates_icon" CHECK ("icon_key" IN
    ('music', 'gamepad', 'fighting', 'computer', 'vr', 'racing', 'competition', 'target', 'sports', 'strategy', 'arcade', 'other'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_experience_templates_name_ci" ON "experience_templates"
  USING btree ((lower("name" COLLATE pg_catalog."und-x-icu") COLLATE pg_catalog."C"));
--> statement-breakpoint
CREATE INDEX "ix_experience_templates_created" ON "experience_templates" USING btree ("created_at", "id");
--> statement-breakpoint
ALTER TABLE "experiences" ADD COLUMN "experience_template_id" uuid;
--> statement-breakpoint
ALTER TABLE "experiences" ADD CONSTRAINT "fk_experiences_template"
  FOREIGN KEY ("experience_template_id") REFERENCES "public"."experience_templates"("id") ON DELETE RESTRICT;
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_experiences_template_event" ON "experiences" USING btree ("experience_template_id", "event_id")
  WHERE "experience_template_id" IS NOT NULL;
--> statement-breakpoint
CREATE FUNCTION "public"."prevent_experience_template_link_change"() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  RAISE EXCEPTION 'Experience template link is immutable'
    USING ERRCODE = '23514', CONSTRAINT = 'experience_template_link_immutable';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "tr_experience_template_link_immutable"
BEFORE UPDATE OF "experience_template_id" ON "public"."experiences"
FOR EACH ROW WHEN (OLD.experience_template_id IS DISTINCT FROM NEW.experience_template_id)
EXECUTE FUNCTION "public"."prevent_experience_template_link_change"();
--> statement-breakpoint
CREATE FUNCTION "public"."require_active_experience_template"() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  archived_at_value timestamptz;
BEGIN
  SELECT t.archived_at INTO archived_at_value
    FROM public.experience_templates t WHERE t.id = NEW.experience_template_id FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Experience template does not exist'
      USING ERRCODE = '23503', CONSTRAINT = 'fk_experiences_template';
  END IF;
  IF archived_at_value IS NOT NULL THEN
    RAISE EXCEPTION 'Experience template is archived'
      USING ERRCODE = '23514', CONSTRAINT = 'experience_template_must_be_active';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "tr_experience_template_must_be_active"
BEFORE INSERT ON "public"."experiences"
FOR EACH ROW WHEN (NEW.experience_template_id IS NOT NULL)
EXECUTE FUNCTION "public"."require_active_experience_template"();
