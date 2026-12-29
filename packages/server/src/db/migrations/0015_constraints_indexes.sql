-- Hand-written prelude (database.md §14): normalize legacy values and
-- dedupe natural keys so the generated CHECK / UNIQUE statements below
-- apply cleanly on existing data. Keepers: history = most recently
-- visited (visit counts summed), clipboard = pinned then most recent,
-- episodes = furthest resume position, stations = earliest saved.
UPDATE "conversations" SET "kind" = 'agent' WHERE "kind" NOT IN ('agent', 'acp', 'assistant', 'chat', 'percy');--> statement-breakpoint
UPDATE "browser_downloads" SET "status" = 'failed' WHERE "status" NOT IN ('downloading', 'complete', 'failed');--> statement-breakpoint
UPDATE "browser_downloads" SET "completed_at" = "created_at" WHERE "completed_at" IS NOT NULL AND "completed_at" < "created_at";--> statement-breakpoint
UPDATE "browser_history" SET "visit_count" = 1 WHERE "visit_count" < 1;--> statement-breakpoint
UPDATE "clipboard_items" SET "kind" = 'text' WHERE "kind" NOT IN ('text', 'html', 'image', 'files');--> statement-breakpoint
UPDATE "music_stations" SET "source" = 'custom' WHERE "source" NOT IN ('custom', 'radio-browser');--> statement-breakpoint
UPDATE "music_stations" SET "bitrate" = 0 WHERE "bitrate" < 0;--> statement-breakpoint
UPDATE "music_stations" SET "play_count" = 0 WHERE "play_count" < 0;--> statement-breakpoint
UPDATE "music_podcast_episodes" SET "duration_sec" = NULL WHERE "duration_sec" < 0;--> statement-breakpoint
UPDATE "music_podcast_episodes" SET "position_sec" = 0 WHERE "position_sec" < 0;--> statement-breakpoint
UPDATE "music_podcast_episodes" SET "episode_no" = NULL WHERE "episode_no" < 0;--> statement-breakpoint
UPDATE "music_podcast_episodes" SET "season_no" = NULL WHERE "season_no" < 0;--> statement-breakpoint
DELETE FROM "music_reports" WHERE "share_id" IS NULL AND "comment_id" IS NULL;--> statement-breakpoint
WITH ranked AS (SELECT "id", "user_id", "url", "visit_count", ROW_NUMBER() OVER (PARTITION BY "user_id", "url" ORDER BY "last_visited_at" DESC, "id" DESC) AS rn, SUM("visit_count") OVER (PARTITION BY "user_id", "url") AS total FROM "browser_history") UPDATE "browser_history" h SET "visit_count" = ranked.total FROM ranked WHERE h."id" = ranked."id" AND ranked.rn = 1;--> statement-breakpoint
DELETE FROM "browser_history" WHERE "id" IN (SELECT "id" FROM (SELECT "id", ROW_NUMBER() OVER (PARTITION BY "user_id", "url" ORDER BY "last_visited_at" DESC, "id" DESC) AS rn FROM "browser_history") d WHERE d.rn > 1);--> statement-breakpoint
DELETE FROM "clipboard_items" WHERE "id" IN (SELECT "id" FROM (SELECT "id", ROW_NUMBER() OVER (PARTITION BY "user_id", "hash" ORDER BY "pinned" DESC, "updated_at" DESC, "id" DESC) AS rn FROM "clipboard_items") d WHERE d.rn > 1);--> statement-breakpoint
DELETE FROM "music_podcast_episodes" WHERE "id" IN (SELECT "id" FROM (SELECT "id", ROW_NUMBER() OVER (PARTITION BY "podcast_id", "guid" ORDER BY "position_sec" DESC, "id" ASC) AS rn FROM "music_podcast_episodes") d WHERE d.rn > 1);--> statement-breakpoint
DELETE FROM "music_stations" WHERE "external_id" <> '' AND "id" IN (SELECT "id" FROM (SELECT "id", ROW_NUMBER() OVER (PARTITION BY "user_id", "source", "external_id" ORDER BY "id" ASC) AS rn FROM "music_stations" WHERE "external_id" <> '') d WHERE d.rn > 1);--> statement-breakpoint
DROP INDEX "browser_history_user_url_idx";--> statement-breakpoint
DROP INDEX "clipboard_items_user_hash_idx";--> statement-breakpoint
DROP INDEX "music_podcast_episodes_podcast_idx";--> statement-breakpoint
DROP INDEX "browser_history_user_idx";--> statement-breakpoint
DROP INDEX "conversations_user_updated_idx";--> statement-breakpoint
ALTER TABLE "chat_messages" ADD COLUMN "client_id" text;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "kind" text DEFAULT 'shared' NOT NULL;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "storage_bytes" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "browser_history_user_url_unique" ON "browser_history" USING btree ("user_id","url");--> statement-breakpoint
CREATE UNIQUE INDEX "clipboard_items_user_hash_unique" ON "clipboard_items" USING btree ("user_id","hash");--> statement-breakpoint
CREATE INDEX "clipboard_items_unpinned_prune_idx" ON "clipboard_items" USING btree ("user_id","updated_at","id") WHERE "clipboard_items"."pinned" = false;--> statement-breakpoint
CREATE INDEX "nodes_live_parent_updated_idx" ON "nodes" USING btree ("owner_id","parent_id","updated_at") WHERE "nodes"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "nodes_live_parent_lower_name_idx" ON "nodes" USING btree ("owner_id","parent_id",lower("name")) WHERE "nodes"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "chat_messages_conversation_client_idx" ON "chat_messages" USING btree ("conversation_id","client_id") WHERE "chat_messages"."client_id" is not null;--> statement-breakpoint
CREATE INDEX "conversations_user_trash_idx" ON "conversations" USING btree ("user_id","deleted_at","id") WHERE "conversations"."deleted_at" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "music_podcast_episodes_podcast_guid_unique" ON "music_podcast_episodes" USING btree ("podcast_id","guid");--> statement-breakpoint
CREATE UNIQUE INDEX "music_stations_user_source_external_unique" ON "music_stations" USING btree ("user_id","source","external_id") WHERE "music_stations"."external_id" <> '';--> statement-breakpoint
CREATE INDEX "workspace_invites_pending_idx" ON "workspace_invites" USING btree ("workspace_id","expires_at") WHERE "workspace_invites"."accepted_at" is null and "workspace_invites"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX "browser_history_user_idx" ON "browser_history" USING btree ("user_id","last_visited_at","id");--> statement-breakpoint
CREATE INDEX "conversations_user_updated_idx" ON "conversations" USING btree ("user_id","updated_at","id") WHERE "conversations"."deleted_at" is null;--> statement-breakpoint
ALTER TABLE "browser_downloads" ADD CONSTRAINT "browser_downloads_status" CHECK ("browser_downloads"."status" in ('downloading', 'complete', 'failed'));--> statement-breakpoint
ALTER TABLE "browser_downloads" ADD CONSTRAINT "browser_downloads_completed_after_created" CHECK ("browser_downloads"."completed_at" is null or "browser_downloads"."completed_at" >= "browser_downloads"."created_at");--> statement-breakpoint
ALTER TABLE "browser_history" ADD CONSTRAINT "browser_history_visit_count_positive" CHECK ("browser_history"."visit_count" >= 1);--> statement-breakpoint
ALTER TABLE "clipboard_items" ADD CONSTRAINT "clipboard_items_kind" CHECK ("clipboard_items"."kind" in ('text', 'html', 'image', 'files'));--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_kind" CHECK ("conversations"."kind" in ('agent', 'acp', 'assistant', 'chat', 'percy'));--> statement-breakpoint
ALTER TABLE "music_podcast_episodes" ADD CONSTRAINT "music_podcast_episodes_ranges" CHECK (("music_podcast_episodes"."duration_sec" is null or "music_podcast_episodes"."duration_sec" >= 0)
        and "music_podcast_episodes"."position_sec" >= 0
        and ("music_podcast_episodes"."episode_no" is null or "music_podcast_episodes"."episode_no" >= 0)
        and ("music_podcast_episodes"."season_no" is null or "music_podcast_episodes"."season_no" >= 0));--> statement-breakpoint
ALTER TABLE "music_reports" ADD CONSTRAINT "music_reports_has_target" CHECK (num_nonnulls("music_reports"."share_id", "music_reports"."comment_id") >= 1);--> statement-breakpoint
ALTER TABLE "music_stations" ADD CONSTRAINT "music_stations_source" CHECK ("music_stations"."source" in ('custom', 'radio-browser'));--> statement-breakpoint
ALTER TABLE "music_stations" ADD CONSTRAINT "music_stations_ranges" CHECK ("music_stations"."bitrate" >= 0 and "music_stations"."play_count" >= 0);--> statement-breakpoint
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_kind" CHECK ("workspaces"."kind" in ('personal', 'shared'));--> statement-breakpoint
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_storage_bytes_nonnegative" CHECK ("workspaces"."storage_bytes" >= 0);