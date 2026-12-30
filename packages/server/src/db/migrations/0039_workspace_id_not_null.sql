-- contract: workspace_id SET NOT NULL flip on the 25 contract tables (row 21).
-- data-migration: idempotent personal-workspace + membership backfill
-- inserts (existing rows only, no seed data) before the flip asserts.
-- The previous app version keeps writing safely: DEFAULT NULL plus the
-- stamp trigger (migration 0019) resolve an omitted/null workspace_id to
-- the row owner's personal workspace before NOT NULL is checked, and
-- explicit workspace values are preserved. The serving host reported
-- zero null workspace_id rows across all 27 workspace tables (25
-- contract + audit/outbox, which stay nullable by design: system actors
-- have no workspace). This migration re-runs the idempotent backfill,
-- asserts every contract table is null-free before altering anything
-- (a dirty table aborts the whole flip naming itself), then sets
-- DEFAULT NULL and NOT NULL and drops the interim validated CHECK only
-- after NOT NULL is in force. The CHECK drop is guarded on
-- pg_constraint.contype = 'c': PostgreSQL 17+ also records NOT NULL as
-- a constraint named <table>_workspace_id_not_null, and an unguarded
-- DROP CONSTRAINT would remove NOT NULL itself on a database where the
-- interim CHECK was already dropped. Every statement is replay-safe.

insert into workspaces (id, owner_id, name, slug, kind)
select gen_random_uuid(), u.id, 'Personal',
  case when exists (
    select 1 from workspaces w where w.owner_id = u.id and w.slug = 'personal'
  ) then 'personal-' || substr(md5(u.id), 1, 8) else 'personal' end,
  'personal'
from "user" u
where not exists (
  select 1 from workspaces w
  where w.owner_id = u.id and w.kind = 'personal' and w.deleted_at is null
)
on conflict do nothing;
insert into workspace_members (workspace_id, user_id, role)
select w.id, w.owner_id, 'owner' from workspaces w
where w.kind = 'personal' and w.deleted_at is null
on conflict do nothing;
update diagrams set workspace_id = w.id from workspaces w where w.owner_id = diagrams.user_id and w.kind = 'personal' and w.deleted_at is null and diagrams.workspace_id is null;
update illustrator_documents set workspace_id = w.id from workspaces w where w.owner_id = illustrator_documents.user_id and w.kind = 'personal' and w.deleted_at is null and illustrator_documents.workspace_id is null;
update presentations set workspace_id = w.id from workspaces w where w.owner_id = presentations.user_id and w.kind = 'personal' and w.deleted_at is null and presentations.workspace_id is null;
update sheet_workbooks set workspace_id = w.id from workspaces w where w.owner_id = sheet_workbooks.user_id and w.kind = 'personal' and w.deleted_at is null and sheet_workbooks.workspace_id is null;
update blender_scenes set workspace_id = w.id from workspaces w where w.owner_id = blender_scenes.user_id and w.kind = 'personal' and w.deleted_at is null and blender_scenes.workspace_id is null;
update cad_designs set workspace_id = w.id from workspaces w where w.owner_id = cad_designs.user_id and w.kind = 'personal' and w.deleted_at is null and cad_designs.workspace_id is null;
update document_states set workspace_id = w.id from workspaces w where w.owner_id = document_states.user_id and w.kind = 'personal' and w.deleted_at is null and document_states.workspace_id is null;
update music_playlists set workspace_id = w.id from workspaces w where w.owner_id = music_playlists.user_id and w.kind = 'personal' and w.deleted_at is null and music_playlists.workspace_id is null;
update video_playlists set workspace_id = w.id from workspaces w where w.owner_id = video_playlists.user_id and w.kind = 'personal' and w.deleted_at is null and video_playlists.workspace_id is null;
update music_tracks set workspace_id = w.id from workspaces w where w.owner_id = music_tracks.user_id and w.kind = 'personal' and w.deleted_at is null and music_tracks.workspace_id is null;
update music_podcasts set workspace_id = w.id from workspaces w where w.owner_id = music_podcasts.user_id and w.kind = 'personal' and w.deleted_at is null and music_podcasts.workspace_id is null;
update music_podcast_episodes set workspace_id = w.id from workspaces w where w.owner_id = music_podcast_episodes.user_id and w.kind = 'personal' and w.deleted_at is null and music_podcast_episodes.workspace_id is null;
update music_stations set workspace_id = w.id from workspaces w where w.owner_id = music_stations.user_id and w.kind = 'personal' and w.deleted_at is null and music_stations.workspace_id is null;
update music_history set workspace_id = w.id from workspaces w where w.owner_id = music_history.user_id and w.kind = 'personal' and w.deleted_at is null and music_history.workspace_id is null;
update music_queue set workspace_id = w.id from workspaces w where w.owner_id = music_queue.user_id and w.kind = 'personal' and w.deleted_at is null and music_queue.workspace_id is null;
update music_acquisitions set workspace_id = w.id from workspaces w where w.owner_id = music_acquisitions.user_id and w.kind = 'personal' and w.deleted_at is null and music_acquisitions.workspace_id is null;
update video_library_items set workspace_id = w.id from workspaces w where w.owner_id = video_library_items.user_id and w.kind = 'personal' and w.deleted_at is null and video_library_items.workspace_id is null;
update video_bookmarks set workspace_id = w.id from workspaces w where w.owner_id = video_bookmarks.user_id and w.kind = 'personal' and w.deleted_at is null and video_bookmarks.workspace_id is null;
update conversations set workspace_id = w.id from workspaces w where w.owner_id = conversations.user_id and w.kind = 'personal' and w.deleted_at is null and conversations.workspace_id is null;
update db_connections set workspace_id = w.id from workspaces w where w.owner_id = db_connections.user_id and w.kind = 'personal' and w.deleted_at is null and db_connections.workspace_id is null;
update ssh_hosts set workspace_id = w.id from workspaces w where w.owner_id = ssh_hosts.user_id and w.kind = 'personal' and w.deleted_at is null and ssh_hosts.workspace_id is null;
update layouts set workspace_id = w.id from workspaces w where w.owner_id = layouts.user_id and w.kind = 'personal' and w.deleted_at is null and layouts.workspace_id is null;
update nodes set workspace_id = w.id from workspaces w where w.owner_id = nodes.owner_id and w.kind = 'personal' and w.deleted_at is null and nodes.workspace_id is null;
update search_chunks set workspace_id = w.id from workspaces w where w.owner_id = search_chunks.user_id and w.kind = 'personal' and w.deleted_at is null and search_chunks.workspace_id is null;
update db_export_schedules set workspace_id = w.id from workspaces w where w.owner_id = db_export_schedules.user_id and w.kind = 'personal' and w.deleted_at is null and db_export_schedules.workspace_id is null;
update audit_events set workspace_id = w.id from workspaces w where w.owner_id = audit_events.user_id and w.kind = 'personal' and w.deleted_at is null and audit_events.workspace_id is null;
update outbox_events set workspace_id = w.id from workspaces w where w.owner_id = outbox_events.user_id and w.kind = 'personal' and w.deleted_at is null and outbox_events.workspace_id is null;
update chat_messages set workspace_id = p.workspace_id from conversations p where p.id = chat_messages.conversation_id and p.workspace_id is not null and chat_messages.workspace_id is null;
update music_playlist_items set workspace_id = p.workspace_id from music_playlists p where p.id = music_playlist_items.playlist_id and p.workspace_id is not null and music_playlist_items.workspace_id is null;
update video_playlist_items set workspace_id = p.workspace_id from video_playlists p where p.id = video_playlist_items.playlist_id and p.workspace_id is not null and video_playlist_items.workspace_id is null;
update music_podcast_bookmarks set workspace_id = p.workspace_id from music_podcast_episodes p where p.id = music_podcast_bookmarks.episode_id and p.workspace_id is not null and music_podcast_bookmarks.workspace_id is null;
update user_active_host set workspace_id = p.workspace_id from ssh_hosts p where p.id = user_active_host.host_id and p.workspace_id is not null and user_active_host.workspace_id is null;
update user_active_host set workspace_id = w.id from workspaces w where w.owner_id = user_active_host.user_id and w.kind = 'personal' and w.deleted_at is null and user_active_host.host_id is null and user_active_host.workspace_id is null;
update workspaces w set storage_bytes =
  coalesce((select sum(b.size_bytes) from file_versions fv
    join blobs b on b.sha256 = fv.blob_sha where fv.workspace_id = w.id), 0)
  + coalesce((select sum(b.size_bytes) from media_derivatives md
    join blobs b on b.sha256 = md.blob_sha where md.workspace_id = w.id), 0)
  + coalesce((select sum(b.size_bytes) from doc_versions dv
    join blobs b on b.sha256 = dv.blob_sha where dv.workspace_id = w.id), 0);
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "diagrams" WHERE "workspace_id" IS NULL) THEN RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in diagrams'; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "illustrator_documents" WHERE "workspace_id" IS NULL) THEN RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in illustrator_documents'; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "presentations" WHERE "workspace_id" IS NULL) THEN RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in presentations'; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "sheet_workbooks" WHERE "workspace_id" IS NULL) THEN RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in sheet_workbooks'; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "blender_scenes" WHERE "workspace_id" IS NULL) THEN RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in blender_scenes'; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "cad_designs" WHERE "workspace_id" IS NULL) THEN RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in cad_designs'; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "document_states" WHERE "workspace_id" IS NULL) THEN RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in document_states'; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "music_playlists" WHERE "workspace_id" IS NULL) THEN RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in music_playlists'; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "video_playlists" WHERE "workspace_id" IS NULL) THEN RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in video_playlists'; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "music_tracks" WHERE "workspace_id" IS NULL) THEN RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in music_tracks'; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "music_podcasts" WHERE "workspace_id" IS NULL) THEN RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in music_podcasts'; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "music_podcast_episodes" WHERE "workspace_id" IS NULL) THEN RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in music_podcast_episodes'; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "music_stations" WHERE "workspace_id" IS NULL) THEN RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in music_stations'; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "music_history" WHERE "workspace_id" IS NULL) THEN RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in music_history'; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "music_queue" WHERE "workspace_id" IS NULL) THEN RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in music_queue'; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "music_acquisitions" WHERE "workspace_id" IS NULL) THEN RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in music_acquisitions'; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "video_library_items" WHERE "workspace_id" IS NULL) THEN RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in video_library_items'; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "video_bookmarks" WHERE "workspace_id" IS NULL) THEN RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in video_bookmarks'; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "conversations" WHERE "workspace_id" IS NULL) THEN RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in conversations'; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "db_connections" WHERE "workspace_id" IS NULL) THEN RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in db_connections'; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "ssh_hosts" WHERE "workspace_id" IS NULL) THEN RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in ssh_hosts'; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "layouts" WHERE "workspace_id" IS NULL) THEN RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in layouts'; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "nodes" WHERE "workspace_id" IS NULL) THEN RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in nodes'; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "search_chunks" WHERE "workspace_id" IS NULL) THEN RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in search_chunks'; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM "db_export_schedules" WHERE "workspace_id" IS NULL) THEN RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in db_export_schedules'; END IF; END $$;--> statement-breakpoint
ALTER TABLE "diagrams" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "diagrams" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'diagrams_workspace_id_not_null' AND conrelid = '"diagrams"'::regclass AND contype = 'c') THEN ALTER TABLE "diagrams" DROP CONSTRAINT "diagrams_workspace_id_not_null"; END IF; END $$;--> statement-breakpoint
ALTER TABLE "illustrator_documents" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "illustrator_documents" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'illustrator_documents_workspace_id_not_null' AND conrelid = '"illustrator_documents"'::regclass AND contype = 'c') THEN ALTER TABLE "illustrator_documents" DROP CONSTRAINT "illustrator_documents_workspace_id_not_null"; END IF; END $$;--> statement-breakpoint
ALTER TABLE "presentations" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "presentations" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'presentations_workspace_id_not_null' AND conrelid = '"presentations"'::regclass AND contype = 'c') THEN ALTER TABLE "presentations" DROP CONSTRAINT "presentations_workspace_id_not_null"; END IF; END $$;--> statement-breakpoint
ALTER TABLE "sheet_workbooks" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "sheet_workbooks" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sheet_workbooks_workspace_id_not_null' AND conrelid = '"sheet_workbooks"'::regclass AND contype = 'c') THEN ALTER TABLE "sheet_workbooks" DROP CONSTRAINT "sheet_workbooks_workspace_id_not_null"; END IF; END $$;--> statement-breakpoint
ALTER TABLE "blender_scenes" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "blender_scenes" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blender_scenes_workspace_id_not_null' AND conrelid = '"blender_scenes"'::regclass AND contype = 'c') THEN ALTER TABLE "blender_scenes" DROP CONSTRAINT "blender_scenes_workspace_id_not_null"; END IF; END $$;--> statement-breakpoint
ALTER TABLE "cad_designs" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "cad_designs" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cad_designs_workspace_id_not_null' AND conrelid = '"cad_designs"'::regclass AND contype = 'c') THEN ALTER TABLE "cad_designs" DROP CONSTRAINT "cad_designs_workspace_id_not_null"; END IF; END $$;--> statement-breakpoint
ALTER TABLE "document_states" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "document_states" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'document_states_workspace_id_not_null' AND conrelid = '"document_states"'::regclass AND contype = 'c') THEN ALTER TABLE "document_states" DROP CONSTRAINT "document_states_workspace_id_not_null"; END IF; END $$;--> statement-breakpoint
ALTER TABLE "music_playlists" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "music_playlists" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'music_playlists_workspace_id_not_null' AND conrelid = '"music_playlists"'::regclass AND contype = 'c') THEN ALTER TABLE "music_playlists" DROP CONSTRAINT "music_playlists_workspace_id_not_null"; END IF; END $$;--> statement-breakpoint
ALTER TABLE "video_playlists" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "video_playlists" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'video_playlists_workspace_id_not_null' AND conrelid = '"video_playlists"'::regclass AND contype = 'c') THEN ALTER TABLE "video_playlists" DROP CONSTRAINT "video_playlists_workspace_id_not_null"; END IF; END $$;--> statement-breakpoint
ALTER TABLE "music_tracks" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "music_tracks" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'music_tracks_workspace_id_not_null' AND conrelid = '"music_tracks"'::regclass AND contype = 'c') THEN ALTER TABLE "music_tracks" DROP CONSTRAINT "music_tracks_workspace_id_not_null"; END IF; END $$;--> statement-breakpoint
ALTER TABLE "music_podcasts" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "music_podcasts" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'music_podcasts_workspace_id_not_null' AND conrelid = '"music_podcasts"'::regclass AND contype = 'c') THEN ALTER TABLE "music_podcasts" DROP CONSTRAINT "music_podcasts_workspace_id_not_null"; END IF; END $$;--> statement-breakpoint
ALTER TABLE "music_podcast_episodes" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "music_podcast_episodes" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'music_podcast_episodes_workspace_id_not_null' AND conrelid = '"music_podcast_episodes"'::regclass AND contype = 'c') THEN ALTER TABLE "music_podcast_episodes" DROP CONSTRAINT "music_podcast_episodes_workspace_id_not_null"; END IF; END $$;--> statement-breakpoint
ALTER TABLE "music_stations" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "music_stations" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'music_stations_workspace_id_not_null' AND conrelid = '"music_stations"'::regclass AND contype = 'c') THEN ALTER TABLE "music_stations" DROP CONSTRAINT "music_stations_workspace_id_not_null"; END IF; END $$;--> statement-breakpoint
ALTER TABLE "music_history" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "music_history" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'music_history_workspace_id_not_null' AND conrelid = '"music_history"'::regclass AND contype = 'c') THEN ALTER TABLE "music_history" DROP CONSTRAINT "music_history_workspace_id_not_null"; END IF; END $$;--> statement-breakpoint
ALTER TABLE "music_queue" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "music_queue" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'music_queue_workspace_id_not_null' AND conrelid = '"music_queue"'::regclass AND contype = 'c') THEN ALTER TABLE "music_queue" DROP CONSTRAINT "music_queue_workspace_id_not_null"; END IF; END $$;--> statement-breakpoint
ALTER TABLE "music_acquisitions" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "music_acquisitions" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'music_acquisitions_workspace_id_not_null' AND conrelid = '"music_acquisitions"'::regclass AND contype = 'c') THEN ALTER TABLE "music_acquisitions" DROP CONSTRAINT "music_acquisitions_workspace_id_not_null"; END IF; END $$;--> statement-breakpoint
ALTER TABLE "video_library_items" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "video_library_items" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'video_library_items_workspace_id_not_null' AND conrelid = '"video_library_items"'::regclass AND contype = 'c') THEN ALTER TABLE "video_library_items" DROP CONSTRAINT "video_library_items_workspace_id_not_null"; END IF; END $$;--> statement-breakpoint
ALTER TABLE "video_bookmarks" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "video_bookmarks" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'video_bookmarks_workspace_id_not_null' AND conrelid = '"video_bookmarks"'::regclass AND contype = 'c') THEN ALTER TABLE "video_bookmarks" DROP CONSTRAINT "video_bookmarks_workspace_id_not_null"; END IF; END $$;--> statement-breakpoint
ALTER TABLE "conversations" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "conversations" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'conversations_workspace_id_not_null' AND conrelid = '"conversations"'::regclass AND contype = 'c') THEN ALTER TABLE "conversations" DROP CONSTRAINT "conversations_workspace_id_not_null"; END IF; END $$;--> statement-breakpoint
ALTER TABLE "db_connections" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "db_connections" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'db_connections_workspace_id_not_null' AND conrelid = '"db_connections"'::regclass AND contype = 'c') THEN ALTER TABLE "db_connections" DROP CONSTRAINT "db_connections_workspace_id_not_null"; END IF; END $$;--> statement-breakpoint
ALTER TABLE "ssh_hosts" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "ssh_hosts" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ssh_hosts_workspace_id_not_null' AND conrelid = '"ssh_hosts"'::regclass AND contype = 'c') THEN ALTER TABLE "ssh_hosts" DROP CONSTRAINT "ssh_hosts_workspace_id_not_null"; END IF; END $$;--> statement-breakpoint
ALTER TABLE "layouts" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "layouts" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'layouts_workspace_id_not_null' AND conrelid = '"layouts"'::regclass AND contype = 'c') THEN ALTER TABLE "layouts" DROP CONSTRAINT "layouts_workspace_id_not_null"; END IF; END $$;--> statement-breakpoint
ALTER TABLE "nodes" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "nodes" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'nodes_workspace_id_not_null' AND conrelid = '"nodes"'::regclass AND contype = 'c') THEN ALTER TABLE "nodes" DROP CONSTRAINT "nodes_workspace_id_not_null"; END IF; END $$;--> statement-breakpoint
ALTER TABLE "search_chunks" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "search_chunks" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'search_chunks_workspace_id_not_null' AND conrelid = '"search_chunks"'::regclass AND contype = 'c') THEN ALTER TABLE "search_chunks" DROP CONSTRAINT "search_chunks_workspace_id_not_null"; END IF; END $$;--> statement-breakpoint
ALTER TABLE "db_export_schedules" ALTER COLUMN "workspace_id" SET DEFAULT null;--> statement-breakpoint
ALTER TABLE "db_export_schedules" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'db_export_schedules_workspace_id_not_null' AND conrelid = '"db_export_schedules"'::regclass AND contype = 'c') THEN ALTER TABLE "db_export_schedules" DROP CONSTRAINT "db_export_schedules_workspace_id_not_null"; END IF; END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "nodes_trashed_owner_deleted_idx" ON "nodes" USING btree ("owner_id","deleted_at") WHERE "nodes"."deleted_at" is not null;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "nodes_trash_purge_idx" ON "nodes" USING btree ("deleted_at","id") WHERE "nodes"."deleted_at" is not null;
