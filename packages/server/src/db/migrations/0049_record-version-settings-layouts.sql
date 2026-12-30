-- expand: version int optimistic-concurrency counter on the editable
-- current-state rows (database.md §10 settings/layouts; nodes, the
-- metadata identity row, already carries the same column). Integer
-- NOT NULL DEFAULT 1 backfills existing rows via Postgres'
-- metadata-only default; writers increment atomically per save and
-- a stale baseVersion conflicts (409/merge). The previous app
-- version writes neither column and reads both fine.
ALTER TABLE "user_settings" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "layouts" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_version_positive" CHECK ("user_settings"."version" >= 1) NOT VALID;--> statement-breakpoint
ALTER TABLE "user_settings" VALIDATE CONSTRAINT "user_settings_version_positive";--> statement-breakpoint
ALTER TABLE "layouts" ADD CONSTRAINT "layouts_version_positive" CHECK ("layouts"."version" >= 1) NOT VALID;--> statement-breakpoint
ALTER TABLE "layouts" VALIDATE CONSTRAINT "layouts_version_positive";
