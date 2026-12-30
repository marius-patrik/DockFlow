-- Replay fix (PLAN row 20): workspaces.kind / storage_bytes and the
-- workspaces_kind CHECK are added by 0015_constraints_indexes.sql;
-- this file originally re-added all three, so the chain could not
-- replay from scratch (fresh Postgres failed at ADD COLUMN "kind").
-- The duplicates are removed here; databases that already recorded
-- the old file hash are recognised via SUPERSEDED_MIGRATION_HASHES
-- in packages/server/src/db/migrate.ts and never re-run this file.
CREATE TABLE "doc_updates" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "doc_updates_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"node_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "doc_updates_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"update" "bytea" NOT NULL,
	"content_hash" text NOT NULL,
	"actor_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "doc_updates_content_hash" CHECK ("doc_updates"."content_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "doc_updates_size_cap" CHECK (pg_column_size("doc_updates"."update") <= 8388608)
);
--> statement-breakpoint
CREATE TABLE "doc_versions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"node_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"version_no" integer NOT NULL,
	"name" text,
	"blob_sha" text NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "doc_versions_version_positive" CHECK ("doc_versions"."version_no" >= 1),
	CONSTRAINT "doc_versions_name_nonempty" CHECK ("doc_versions"."name" is null or length(btrim("doc_versions"."name")) > 0)
);
--> statement-breakpoint
ALTER TABLE "audit_events" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "outbox_events" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "outbox_events" ADD COLUMN "request_id" text;--> statement-breakpoint
ALTER TABLE "document_states" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "nodes" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "search_chunks" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "blender_scenes" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "cad_designs" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "conversations" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "db_connections" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "diagrams" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "illustrator_documents" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "layouts" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "music_acquisitions" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "music_history" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "music_playlists" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "music_podcast_episodes" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "music_podcasts" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "music_queue" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "music_stations" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "music_tracks" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "presentations" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "sheet_workbooks" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "ssh_hosts" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "video_bookmarks" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "video_library_items" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "video_playlists" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "doc_updates" ADD CONSTRAINT "doc_updates_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doc_updates" ADD CONSTRAINT "doc_updates_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doc_updates" ADD CONSTRAINT "doc_updates_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doc_versions" ADD CONSTRAINT "doc_versions_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doc_versions" ADD CONSTRAINT "doc_versions_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doc_versions" ADD CONSTRAINT "doc_versions_blob_sha_blobs_sha256_fk" FOREIGN KEY ("blob_sha") REFERENCES "public"."blobs"("sha256") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doc_versions" ADD CONSTRAINT "doc_versions_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "doc_updates_node_seq_idx" ON "doc_updates" USING btree ("node_id","seq");--> statement-breakpoint
CREATE INDEX "doc_updates_workspace_idx" ON "doc_updates" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "doc_updates_actor_idx" ON "doc_updates" USING btree ("actor_id");--> statement-breakpoint
CREATE UNIQUE INDEX "doc_versions_node_version_idx" ON "doc_versions" USING btree ("node_id","version_no");--> statement-breakpoint
CREATE INDEX "doc_versions_workspace_idx" ON "doc_versions" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "doc_versions_blob_idx" ON "doc_versions" USING btree ("blob_sha");--> statement-breakpoint
CREATE INDEX "doc_versions_created_by_idx" ON "doc_versions" USING btree ("created_by");--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outbox_events" ADD CONSTRAINT "outbox_events_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_states" ADD CONSTRAINT "document_states_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nodes" ADD CONSTRAINT "nodes_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "search_chunks" ADD CONSTRAINT "search_chunks_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blender_scenes" ADD CONSTRAINT "blender_scenes_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cad_designs" ADD CONSTRAINT "cad_designs_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "db_connections" ADD CONSTRAINT "db_connections_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "diagrams" ADD CONSTRAINT "diagrams_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "illustrator_documents" ADD CONSTRAINT "illustrator_documents_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "layouts" ADD CONSTRAINT "layouts_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_acquisitions" ADD CONSTRAINT "music_acquisitions_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_history" ADD CONSTRAINT "music_history_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_playlists" ADD CONSTRAINT "music_playlists_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_podcast_episodes" ADD CONSTRAINT "music_podcast_episodes_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_podcasts" ADD CONSTRAINT "music_podcasts_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_queue" ADD CONSTRAINT "music_queue_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_stations" ADD CONSTRAINT "music_stations_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_tracks" ADD CONSTRAINT "music_tracks_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presentations" ADD CONSTRAINT "presentations_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sheet_workbooks" ADD CONSTRAINT "sheet_workbooks_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ssh_hosts" ADD CONSTRAINT "ssh_hosts_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_bookmarks" ADD CONSTRAINT "video_bookmarks_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_library_items" ADD CONSTRAINT "video_library_items_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_playlists" ADD CONSTRAINT "video_playlists_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_events_workspace_idx" ON "audit_events" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "outbox_events_workspace_idx" ON "outbox_events" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "document_states_workspace_idx" ON "document_states" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "nodes_workspace_idx" ON "nodes" USING btree ("workspace_id","owner_id");--> statement-breakpoint
CREATE INDEX "search_chunks_workspace_idx" ON "search_chunks" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "blender_scenes_workspace_idx" ON "blender_scenes" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "cad_designs_workspace_idx" ON "cad_designs" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "conversations_workspace_idx" ON "conversations" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "db_connections_workspace_idx" ON "db_connections" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "diagrams_workspace_idx" ON "diagrams" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "illustrator_documents_workspace_idx" ON "illustrator_documents" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "layouts_workspace_idx" ON "layouts" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "music_acquisitions_workspace_idx" ON "music_acquisitions" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "music_history_workspace_idx" ON "music_history" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "music_playlists_workspace_idx" ON "music_playlists" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "music_podcast_episodes_workspace_idx" ON "music_podcast_episodes" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "music_podcasts_workspace_idx" ON "music_podcasts" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "music_queue_workspace_idx" ON "music_queue" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "music_stations_workspace_idx" ON "music_stations" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "music_tracks_workspace_idx" ON "music_tracks" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "presentations_workspace_idx" ON "presentations" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "sheet_workbooks_workspace_idx" ON "sheet_workbooks" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "ssh_hosts_workspace_idx" ON "ssh_hosts" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "video_bookmarks_workspace_idx" ON "video_bookmarks" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "video_library_items_workspace_idx" ON "video_library_items" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "video_playlists_workspace_idx" ON "video_playlists" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "workspaces_personal_owner_idx" ON "workspaces" USING btree ("owner_id") WHERE "workspaces"."kind" = 'personal' and "workspaces"."deleted_at" is null;--> statement-breakpoint
--> statement-breakpoint
-- Workspace_id backfill (row 27): personal workspaces + null fill + storage reconcile.
-- Verbatim WORKSPACE_BACKFILL_SQL (packages/server/src/db/workspace-backfill-sql.ts),
-- which db:push also applies so both convergence paths land the same state.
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
update audit_events set workspace_id = w.id from workspaces w where w.owner_id = audit_events.user_id and w.kind = 'personal' and w.deleted_at is null and audit_events.workspace_id is null;
update outbox_events set workspace_id = w.id from workspaces w where w.owner_id = outbox_events.user_id and w.kind = 'personal' and w.deleted_at is null and outbox_events.workspace_id is null;
update workspaces w set storage_bytes =
  coalesce((select sum(b.size_bytes) from file_versions fv
    join blobs b on b.sha256 = fv.blob_sha where fv.workspace_id = w.id), 0)
  + coalesce((select sum(b.size_bytes) from media_derivatives md
    join blobs b on b.sha256 = md.blob_sha where md.workspace_id = w.id), 0)
  + coalesce((select sum(b.size_bytes) from doc_versions dv
    join blobs b on b.sha256 = dv.blob_sha where dv.workspace_id = w.id), 0);
--> statement-breakpoint
-- Append-only history guards (row 25), verbatim APPEND_ONLY_SQL
-- (packages/server/src/db/append-only-sql.ts).
create or replace function dockflow_append_only_guard() returns trigger
language plpgsql as $$
declare
  allowed text[] := string_to_array(coalesce(tg_argv[0], ''), ',');
  old_row jsonb;
  new_row jsonb;
  key_name text;
begin
  if coalesce(current_setting('app.append_only_purge', true), '') = 'on' then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' then
    raise exception 'append-only table % refuses DELETE', tg_table_name
      using errcode = '42501';
  end if;
  old_row := to_jsonb(old);
  new_row := to_jsonb(new);
  for key_name in select jsonb_object_keys(old_row) loop
    if old_row -> key_name is distinct from new_row -> key_name
       and not (key_name = any (allowed) and new_row -> key_name = 'null'::jsonb) then
      raise exception 'append-only table % refuses UPDATE of %', tg_table_name, key_name
        using errcode = '42501';
    end if;
  end loop;
  return new;
end;
$$;
drop trigger if exists audit_events_append_only on audit_events;
create trigger audit_events_append_only before update or delete on audit_events for each row execute function dockflow_append_only_guard('user_id,actor_id');
drop trigger if exists doc_updates_append_only on doc_updates;
create trigger doc_updates_append_only before update or delete on doc_updates for each row execute function dockflow_append_only_guard('actor_id');
drop trigger if exists doc_versions_append_only on doc_versions;
create trigger doc_versions_append_only before update or delete on doc_versions for each row execute function dockflow_append_only_guard('created_by');
drop trigger if exists file_versions_append_only on file_versions;
create trigger file_versions_append_only before update or delete on file_versions for each row execute function dockflow_append_only_guard('created_by');
