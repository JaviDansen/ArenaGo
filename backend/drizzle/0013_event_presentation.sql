ALTER TABLE "events" ADD COLUMN "icon_key" varchar(32);
--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "location" varchar(240);
--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "ck_events_icon" CHECK ("icon_key" IS NULL OR "icon_key" IN ('music','gamepad','fighting','computer','vr','racing','competition','target','sports','strategy','arcade','other'));
