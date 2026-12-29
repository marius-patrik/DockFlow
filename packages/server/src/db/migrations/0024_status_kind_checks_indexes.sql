-- PLAN rows 10+12 (database.md §14/§6): close the remaining
-- status/kind/type/engine/source columns with CHECKs (value sets
-- from the input enums / classifiers that write them) and index
-- the hot owner-first list paths those columns filter by.
-- Hand-written prelude: normalize legacy values outside each set
-- to the column default (or nearest safe value) so the CHECKs
-- apply cleanly on existing data, mirroring 0015.
UPDATE "music_tracks" SET "residency" = 'remote' WHERE "residency" NOT IN ('client', 'server', 'remote');--> statement-breakpoint
UPDATE "music_acquisitions" SET "kind" = 'http' WHERE "kind" NOT IN ('magnet', 'youtube', 'http');--> statement-breakpoint
UPDATE "music_acquisitions" SET "status" = 'failed' WHERE "status" NOT IN ('queued', 'downloading', 'done', 'failed');--> statement-breakpoint
UPDATE "music_playlists" SET "kind" = 'manual' WHERE "kind" NOT IN ('manual', 'smart');--> statement-breakpoint
UPDATE "music_shares" SET "kind" = 'track' WHERE "kind" NOT IN ('track', 'album', 'playlist');--> statement-breakpoint
UPDATE "music_shares" SET "visibility" = 'link' WHERE "visibility" NOT IN ('link', 'public');--> statement-breakpoint
UPDATE "keychain_items" SET "type" = 'note' WHERE "type" NOT IN ('login', 'passkey', 'otp', 'card', 'identity', 'note', 'key');--> statement-breakpoint
UPDATE "keychain_shares" SET "type" = 'login' WHERE "type" NOT IN ('login', 'passkey', 'otp', 'card', 'identity', 'note', 'key');--> statement-breakpoint
UPDATE "pdf_annotations" SET "type" = 'note' WHERE "type" NOT IN ('highlight', 'note');--> statement-breakpoint
UPDATE "video_library_items" SET "kind" = 'other' WHERE "kind" NOT IN ('movie', 'show', 'other');--> statement-breakpoint
UPDATE "db_connections" SET "engine" = 'postgres' WHERE "engine" NOT IN ('postgres', 'mysql', 'sqlite');--> statement-breakpoint
UPDATE "ssh_hosts" SET "source" = 'manual' WHERE "source" NOT IN ('manual', 'ssh-config');--> statement-breakpoint
CREATE INDEX "keychain_items_user_type_idx" ON "keychain_items" USING btree ("user_id","type");--> statement-breakpoint
CREATE INDEX "music_acquisitions_active_idx" ON "music_acquisitions" USING btree ("user_id","created_at") WHERE "music_acquisitions"."status" in ('queued', 'downloading');--> statement-breakpoint
CREATE INDEX "music_playlists_user_kind_updated_idx" ON "music_playlists" USING btree ("user_id","kind","updated_at");--> statement-breakpoint
CREATE INDEX "music_shares_live_idx" ON "music_shares" USING btree ("user_id","created_at") WHERE "music_shares"."revoked" = false;--> statement-breakpoint
CREATE INDEX "music_tracks_user_residency_created_idx" ON "music_tracks" USING btree ("user_id","residency","created_at");--> statement-breakpoint
CREATE INDEX "video_library_items_user_kind_updated_idx" ON "video_library_items" USING btree ("user_id","kind","updated_at");--> statement-breakpoint
ALTER TABLE "keychain_items" ADD CONSTRAINT "keychain_items_type" CHECK ("keychain_items"."type" in ('login', 'passkey', 'otp', 'card', 'identity', 'note', 'key'));--> statement-breakpoint
ALTER TABLE "keychain_shares" ADD CONSTRAINT "keychain_shares_type" CHECK ("keychain_shares"."type" in ('login', 'passkey', 'otp', 'card', 'identity', 'note', 'key'));--> statement-breakpoint
ALTER TABLE "pdf_annotations" ADD CONSTRAINT "pdf_annotations_type" CHECK ("pdf_annotations"."type" in ('highlight', 'note'));--> statement-breakpoint
ALTER TABLE "db_connections" ADD CONSTRAINT "db_connections_engine" CHECK ("db_connections"."engine" in ('postgres', 'mysql', 'sqlite'));--> statement-breakpoint
ALTER TABLE "music_acquisitions" ADD CONSTRAINT "music_acquisitions_kind" CHECK ("music_acquisitions"."kind" in ('magnet', 'youtube', 'http'));--> statement-breakpoint
ALTER TABLE "music_acquisitions" ADD CONSTRAINT "music_acquisitions_status" CHECK ("music_acquisitions"."status" in ('queued', 'downloading', 'done', 'failed'));--> statement-breakpoint
ALTER TABLE "music_playlists" ADD CONSTRAINT "music_playlists_kind" CHECK ("music_playlists"."kind" in ('manual', 'smart'));--> statement-breakpoint
ALTER TABLE "music_shares" ADD CONSTRAINT "music_shares_kind" CHECK ("music_shares"."kind" in ('track', 'album', 'playlist'));--> statement-breakpoint
ALTER TABLE "music_shares" ADD CONSTRAINT "music_shares_visibility" CHECK ("music_shares"."visibility" in ('link', 'public'));--> statement-breakpoint
ALTER TABLE "music_tracks" ADD CONSTRAINT "music_tracks_residency" CHECK ("music_tracks"."residency" in ('client', 'server', 'remote'));--> statement-breakpoint
ALTER TABLE "ssh_hosts" ADD CONSTRAINT "ssh_hosts_source" CHECK ("ssh_hosts"."source" in ('manual', 'ssh-config'));--> statement-breakpoint
ALTER TABLE "video_library_items" ADD CONSTRAINT "video_library_items_kind" CHECK ("video_library_items"."kind" in ('movie', 'show', 'other'));