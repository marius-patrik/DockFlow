-- expand: workspace_id DEFAULT NULL on contract tables (row 21).
-- Insert-type preparation for the gated SET NOT NULL flip: a column
-- with a default stays optional on Drizzle inserts after .notNull()
-- lands, Postgres applies this default, and the stamp trigger
-- (migration 0019) replaces the null with the row owner's personal
-- workspace before any NOT NULL check. No nullability change here:
-- the column stays nullable and the validated CHECK stays in force
-- until the serving host reports zero nulls. SET DEFAULT is
-- idempotent, so replaying this migration converges.
ALTER TABLE "document_states" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "nodes" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "search_chunks" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "blender_scenes" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "cad_designs" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "conversations" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "db_connections" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "diagrams" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "illustrator_documents" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "layouts" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "music_acquisitions" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "music_history" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "music_playlists" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "music_podcast_episodes" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "music_podcasts" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "music_queue" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "music_stations" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "music_tracks" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "presentations" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "sheet_workbooks" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "ssh_hosts" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "video_bookmarks" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "video_library_items" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "video_playlists" ALTER COLUMN "workspace_id" SET DEFAULT null;