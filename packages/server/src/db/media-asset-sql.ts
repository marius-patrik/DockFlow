/**
 * Unified media assets (database.md §1, migration 0066): every
 * `music_tracks` / `video_library_items` row points at a
 * `media_assets` node subtype carrying duration/codec/dimensions/
 * sample-rate metadata. A trigger is the general mechanism — all
 * writers (tRPC, importers, panel SQL, previous app version) get
 * the asset without each call site remembering:
 *
 * - AFTER INSERT: create the `media` node (unique live sibling name
 *   allocated under the per-owner advisory lock, suffixing like
 *   `node-sibling-name.ts`) + `media_assets` row from the source
 *   columns, then link `media_asset_node_id` back.
 * - AFTER UPDATE of the metadata columns: sync the asset row.
 * - `MEDIA_ASSET_BACKFILL_SQL` runs the same ensure function over
 *   pre-existing rows (migration 0066 + `db:push` convergence).
 *
 * Idempotent throughout: ensure is a no-op for linked rows, triggers
 * drop+create. Runs as SECURITY DEFINER in `dockflow_private` so
 * the app role needs no extra grants on the helper.
 */
export const MEDIA_ASSET_SQL = `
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
`;

/** Backfill every unlinked track/item (migration 0066, db:push). */
export const MEDIA_ASSET_BACKFILL_SQL = `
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
`;
