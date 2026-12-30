-- expand: unified media_assets
-- data-migration: backfill creates media node+asset rows for existing
-- tracks/items via ensure_media_asset (idempotent, linked rows skip). + derivatives node FK (database.md §1).
-- media_assets is the nodes subtype (node_id PK/FK CASCADE) music
-- and video both point at (media_asset_node_id, unique per source);
-- the trigger below creates + syncs it for every writer, and the
-- backfill links existing tracks/items. media_derivatives.node_id
-- becomes a real FK to nodes (orphan derivative rows are
-- regenerable and deleted first). Trigger/backfill SQL is verbatim
-- from packages/server/src/db/media-asset-sql.ts, which db:push
-- also applies.
SET search_path = app, auth, system, public, pg_temp;--> statement-breakpoint
CREATE TABLE "media_assets" (
	"node_id" uuid PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"workspace_id" uuid DEFAULT null NOT NULL,
	"kind" text NOT NULL,
	"blob_sha" text,
	"duration_ms" bigint,
	"codec" text,
	"container" text,
	"width" integer,
	"height" integer,
	"sample_rate" integer,
	"channels" integer,
	"bitrate_kbps" integer,
	"size_bytes" bigint,
	"schema_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_assets_kind" CHECK ("kind" in ('audio', 'video', 'image')),
	CONSTRAINT "media_assets_duration_nonneg" CHECK ("duration_ms" is null or "duration_ms" >= 0),
	CONSTRAINT "media_assets_dimensions_positive" CHECK (("width" is null or "width" > 0) and ("height" is null or "height" > 0)),
	CONSTRAINT "media_assets_audio_positive" CHECK (("sample_rate" is null or "sample_rate" > 0) and ("channels" is null or "channels" > 0) and ("bitrate_kbps" is null or "bitrate_kbps" > 0)),
	CONSTRAINT "media_assets_size_nonneg" CHECK ("size_bytes" is null or "size_bytes" >= 0),
	CONSTRAINT "media_assets_schema_version_positive" CHECK ("schema_version" >= 1)
);
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "app"."nodes"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "auth"."user"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "app"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_blob_sha_blobs_sha256_fk" FOREIGN KEY ("blob_sha") REFERENCES "app"."blobs"("sha256") ON DELETE restrict ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "media_assets_workspace_kind_idx" ON "media_assets" ("workspace_id", "kind");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "media_assets_owner_idx" ON "media_assets" ("owner_id", "kind");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "media_assets_blob_idx" ON "media_assets" ("blob_sha");
--> statement-breakpoint
ALTER TABLE "music_tracks" ADD COLUMN IF NOT EXISTS "media_asset_node_id" uuid;
--> statement-breakpoint
ALTER TABLE "video_library_items" ADD COLUMN IF NOT EXISTS "media_asset_node_id" uuid;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "music_tracks" ADD CONSTRAINT "music_tracks_media_asset_node_id_media_assets_node_id_fk" FOREIGN KEY ("media_asset_node_id") REFERENCES "app"."media_assets"("node_id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "video_library_items" ADD CONSTRAINT "video_library_items_media_asset_node_id_media_assets_node_id_fk" FOREIGN KEY ("media_asset_node_id") REFERENCES "app"."media_assets"("node_id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "music_tracks_media_asset_idx" ON "music_tracks" ("media_asset_node_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "video_library_items_media_asset_idx" ON "video_library_items" ("media_asset_node_id");
--> statement-breakpoint
DELETE FROM "media_derivatives" WHERE NOT EXISTS (SELECT 1 FROM "nodes" WHERE "nodes"."id" = "media_derivatives"."node_id");
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "media_derivatives" ADD CONSTRAINT "media_derivatives_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "app"."nodes"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS media_assets_stamp_workspace_id ON "media_assets";
--> statement-breakpoint
CREATE TRIGGER media_assets_stamp_workspace_id BEFORE INSERT OR UPDATE OF workspace_id, owner_id ON "media_assets" FOR EACH ROW EXECUTE FUNCTION dockflow_private.stamp_workspace_id('owner_id');
--> statement-breakpoint
DROP TRIGGER IF EXISTS media_assets_set_updated_at ON "media_assets";
--> statement-breakpoint
CREATE TRIGGER media_assets_set_updated_at BEFORE UPDATE ON "media_assets" FOR EACH ROW EXECUTE FUNCTION public.dockflow_set_updated_at();
--> statement-breakpoint
create schema if not exists dockflow_private;
grant usage on schema dockflow_private to public;

create or replace function dockflow_private.ensure_media_asset(source text, source_id integer)
returns uuid
language plpgsql
security definer
set search_path = app, auth, system, public, pg_temp
as $$
declare
  owner text;
  workspace uuid;
  asset_kind text;
  base_name text;
  candidate text;
  suffix integer;
  node_id uuid;
  linked uuid;
begin
  if source = 'music_tracks' then
    select user_id, workspace_id, media_asset_node_id,
           coalesce(nullif(trim(title), ''), 'Untitled track')
      into owner, workspace, linked, base_name
      from app.music_tracks where id = source_id;
    asset_kind := 'audio';
  elsif source = 'video_library_items' then
    select user_id, workspace_id, media_asset_node_id,
           coalesce(nullif(trim(title), ''), 'Untitled video')
      into owner, workspace, linked, base_name
      from app.video_library_items where id = source_id;
    asset_kind := 'video';
  else
    raise exception 'ensure_media_asset: unknown source %', source;
  end if;
  if owner is null then
    return null;
  end if;
  if linked is not null then
    return linked;
  end if;
  perform pg_advisory_xact_lock(hashtext('dockflow-node-sibling:' || owner));
  candidate := base_name;
  suffix := 1;
  while exists (
    select 1 from app.nodes
     where owner_id = owner and parent_id is null and deleted_at is null
       and lower(name) = lower(candidate)
  ) loop
    suffix := suffix + 1;
    candidate := base_name || ' (' || suffix || ')';
  end loop;
  insert into app.nodes (id, owner_id, workspace_id, kind, name)
  values (dockflow_private.uuidv7(), owner, workspace, 'media', candidate)
  returning id into node_id;
  if source = 'music_tracks' then
    insert into app.media_assets
      (node_id, owner_id, workspace_id, kind, blob_sha, duration_ms, codec, size_bytes)
    select node_id, user_id, workspace_id, asset_kind, blob_sha, duration_ms, format, size_bytes
      from app.music_tracks where id = source_id;
    update app.music_tracks set media_asset_node_id = node_id where id = source_id;
  else
    insert into app.media_assets
      (node_id, owner_id, workspace_id, kind, blob_sha, duration_ms, codec, container,
       width, height, size_bytes)
    select node_id, user_id, workspace_id, asset_kind, blob_sha,
           duration_sec::bigint * 1000, video_codec, container, width, height, size_bytes
      from app.video_library_items where id = source_id;
    update app.video_library_items set media_asset_node_id = node_id where id = source_id;
  end if;
  return node_id;
end;
$$;

create or replace function dockflow_private.sync_media_asset() returns trigger
language plpgsql
security definer
set search_path = app, auth, system, public, pg_temp
as $$
begin
  if new.media_asset_node_id is null then
    perform dockflow_private.ensure_media_asset(tg_table_name, new.id);
    return new;
  end if;
  if tg_table_name = 'music_tracks' then
    update app.media_assets
       set blob_sha = new.blob_sha, duration_ms = new.duration_ms,
           codec = new.format, size_bytes = new.size_bytes, updated_at = now()
     where node_id = new.media_asset_node_id;
  else
    update app.media_assets
       set blob_sha = new.blob_sha,
           duration_ms = new.duration_sec::bigint * 1000,
           codec = new.video_codec, container = new.container,
           width = new.width, height = new.height,
           size_bytes = new.size_bytes, updated_at = now()
     where node_id = new.media_asset_node_id;
  end if;
  return new;
end;
$$;

grant execute on function dockflow_private.ensure_media_asset(text, integer) to public;
grant execute on function dockflow_private.sync_media_asset() to public;

create or replace function dockflow_private.uuidv7() returns uuid
language plpgsql
set search_path = app, auth, system, public, pg_temp
as $$
declare
  hex text;
begin
  hex := lpad(to_hex((extract(epoch from clock_timestamp()) * 1000)::bigint), 12, '0')
    || substr(replace(gen_random_uuid()::text, '-', ''), 13, 20);
  return (
    substr(hex, 1, 8) || '-' || substr(hex, 9, 4) || '-7' || substr(hex, 14, 3)
    || '-' || substr('89ab', 1 + floor(random() * 4)::int, 1) || substr(hex, 18, 3)
    || '-' || substr(hex, 21, 12)
  )::uuid;
end;
$$;

drop trigger if exists music_tracks_media_asset on app.music_tracks;
create trigger music_tracks_media_asset
  after insert or update of title, duration_ms, format, size_bytes, blob_sha
  on app.music_tracks
  for each row execute function dockflow_private.sync_media_asset();

drop trigger if exists video_library_items_media_asset on app.video_library_items;
create trigger video_library_items_media_asset
  after insert or update of title, duration_sec, video_codec, container, width, height,
    size_bytes, blob_sha
  on app.video_library_items
  for each row execute function dockflow_private.sync_media_asset();
--> statement-breakpoint
do $$
declare
  row_id integer;
begin
  for row_id in select id from app.music_tracks where media_asset_node_id is null order by id loop
    perform dockflow_private.ensure_media_asset('music_tracks', row_id);
  end loop;
  for row_id in select id from app.video_library_items where media_asset_node_id is null order by id loop
    perform dockflow_private.ensure_media_asset('video_library_items', row_id);
  end loop;
end $$;
--> statement-breakpoint
-- Tenant RLS for media_assets (verbatim builder; idempotent).
do $$
declare
  t text;
begin
  foreach t in array array['diagrams', 'illustrator_documents', 'presentations', 'sheet_workbooks', 'blender_scenes', 'cad_designs', 'document_states', 'music_playlists', 'video_playlists', 'music_tracks', 'music_podcasts', 'music_podcast_episodes', 'music_stations', 'music_history', 'music_queue', 'music_acquisitions', 'video_library_items', 'video_bookmarks', 'conversations', 'db_connections', 'ssh_hosts', 'layouts', 'nodes', 'media_assets', 'search_chunks', 'db_export_schedules'] loop
    if exists (select from pg_tables where schemaname = 'app' and tablename = t) then
      execute format('alter table app.%I enable row level security', t);
      execute format('drop policy if exists %I on app.%I', t || '_tenant_member_all', t);
      execute format(
        'create policy %I on app.%I as permissive for all to public using (%s) with check (%s)',
        t || '_tenant_member_all', t, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
    end if;
  end loop;
end $$;
