ALTER TABLE "experience_templates" ADD COLUMN "default_stations" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "experience_templates" ADD CONSTRAINT "ck_experience_templates_default_stations" CHECK (CASE WHEN jsonb_typeof("experience_templates"."default_stations") = 'array'
    THEN jsonb_array_length("experience_templates"."default_stations") <= 100
      AND NOT jsonb_path_exists("experience_templates"."default_stations", '$[*] ? (@.type() != "string")')
    ELSE false END);
