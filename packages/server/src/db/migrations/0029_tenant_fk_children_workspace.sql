-- expand: parent-derived workspace_id on the composite-FK children
-- (PLAN row 9, database.md §2 box 3). chat_messages, both
-- playlist-item joins, music_podcast_bookmarks and user_active_host
-- gain a nullable workspace_id FK + workspace-leading index,
-- backfilled from their defining parent and trigger-stamped from the
-- parent on every write (verbatim WORKSPACE_STAMP_SQL +
-- WORKSPACE_BACKFILL_SQL below, the same convergence db:push runs
-- after the push). No CHECK / NOT NULL yet: that contract, with the
-- composite FK swap, rides the workspace_id SET NOT NULL flip
-- (row 21). outbox_deliveries is excluded (MATCH semantics undecided).
-- Numbering: 0027 is the next free migration number across dev
-- (0024/0025 landed) and queued branches (0026 on
-- agent/slot-15-todo-db-workspace-not-null); the journal idx on this
-- stack renumbers at land time to sit after them.
ALTER TABLE "chat_messages" ADD COLUMN IF NOT EXISTS "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "music_playlist_items" ADD COLUMN IF NOT EXISTS "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "music_podcast_bookmarks" ADD COLUMN IF NOT EXISTS "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "user_active_host" ADD COLUMN IF NOT EXISTS "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "video_playlist_items" ADD COLUMN IF NOT EXISTS "workspace_id" uuid;--> statement-breakpoint
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chat_messages_workspace_id_workspaces_id_fk') THEN ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'music_playlist_items_workspace_id_workspaces_id_fk') THEN ALTER TABLE "music_playlist_items" ADD CONSTRAINT "music_playlist_items_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'music_podcast_bookmarks_workspace_id_workspaces_id_fk') THEN ALTER TABLE "music_podcast_bookmarks" ADD CONSTRAINT "music_podcast_bookmarks_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_active_host_workspace_id_workspaces_id_fk') THEN ALTER TABLE "user_active_host" ADD CONSTRAINT "user_active_host_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'video_playlist_items_workspace_id_workspaces_id_fk') THEN ALTER TABLE "video_playlist_items" ADD CONSTRAINT "video_playlist_items_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action; END IF; END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "chat_messages_workspace_idx" ON "chat_messages" USING btree ("workspace_id","conversation_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "music_playlist_items_workspace_idx" ON "music_playlist_items" USING btree ("workspace_id","playlist_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "music_podcast_bookmarks_workspace_idx" ON "music_podcast_bookmarks" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "user_active_host_workspace_idx" ON "user_active_host" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "video_playlist_items_workspace_idx" ON "video_playlist_items" USING btree ("workspace_id","playlist_id");--> statement-breakpoint
create schema if not exists dockflow_private;
grant usage on schema dockflow_private to public;

create or replace function dockflow_private.stamp_workspace_id() returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  row_json jsonb := to_jsonb(new);
  row_owner_id text := row_json ->> tg_argv[0];
  personal_id uuid;
begin
  if row_json ->> 'workspace_id' is not null or row_owner_id is null or row_owner_id = '' then
    return new;
  end if;
  select w.id into personal_id from public.workspaces w
  where w.owner_id = row_owner_id and w.kind = 'personal' and w.deleted_at is null
  limit 1;
  if personal_id is null then
    insert into public.workspaces (id, owner_id, name, slug, kind)
    select gen_random_uuid(), row_owner_id, 'Personal',
      case when exists (
        select 1 from public.workspaces w
        where w.owner_id = row_owner_id and w.slug = 'personal'
      ) then 'personal-' || substr(md5(row_owner_id), 1, 8) else 'personal' end,
      'personal'
    on conflict do nothing;
    select w.id into personal_id from public.workspaces w
    where w.owner_id = row_owner_id and w.kind = 'personal' and w.deleted_at is null
    limit 1;
    if personal_id is not null then
      insert into public.workspace_members (workspace_id, user_id, role)
      values (personal_id, row_owner_id, 'owner')
      on conflict do nothing;
    end if;
  end if;
  if personal_id is null then
    return new;
  end if;
  return jsonb_populate_record(new, jsonb_build_object('workspace_id', personal_id));
end;
$$;

grant execute on function dockflow_private.stamp_workspace_id() to public;
drop trigger if exists diagrams_stamp_workspace_id on diagrams;
create trigger diagrams_stamp_workspace_id before insert or update of workspace_id, user_id on diagrams for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists illustrator_documents_stamp_workspace_id on illustrator_documents;
create trigger illustrator_documents_stamp_workspace_id before insert or update of workspace_id, user_id on illustrator_documents for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists presentations_stamp_workspace_id on presentations;
create trigger presentations_stamp_workspace_id before insert or update of workspace_id, user_id on presentations for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists sheet_workbooks_stamp_workspace_id on sheet_workbooks;
create trigger sheet_workbooks_stamp_workspace_id before insert or update of workspace_id, user_id on sheet_workbooks for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists blender_scenes_stamp_workspace_id on blender_scenes;
create trigger blender_scenes_stamp_workspace_id before insert or update of workspace_id, user_id on blender_scenes for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists cad_designs_stamp_workspace_id on cad_designs;
create trigger cad_designs_stamp_workspace_id before insert or update of workspace_id, user_id on cad_designs for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists document_states_stamp_workspace_id on document_states;
create trigger document_states_stamp_workspace_id before insert or update of workspace_id, user_id on document_states for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists music_playlists_stamp_workspace_id on music_playlists;
create trigger music_playlists_stamp_workspace_id before insert or update of workspace_id, user_id on music_playlists for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists video_playlists_stamp_workspace_id on video_playlists;
create trigger video_playlists_stamp_workspace_id before insert or update of workspace_id, user_id on video_playlists for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists music_tracks_stamp_workspace_id on music_tracks;
create trigger music_tracks_stamp_workspace_id before insert or update of workspace_id, user_id on music_tracks for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists music_podcasts_stamp_workspace_id on music_podcasts;
create trigger music_podcasts_stamp_workspace_id before insert or update of workspace_id, user_id on music_podcasts for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists music_podcast_episodes_stamp_workspace_id on music_podcast_episodes;
create trigger music_podcast_episodes_stamp_workspace_id before insert or update of workspace_id, user_id on music_podcast_episodes for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists music_stations_stamp_workspace_id on music_stations;
create trigger music_stations_stamp_workspace_id before insert or update of workspace_id, user_id on music_stations for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists music_history_stamp_workspace_id on music_history;
create trigger music_history_stamp_workspace_id before insert or update of workspace_id, user_id on music_history for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists music_queue_stamp_workspace_id on music_queue;
create trigger music_queue_stamp_workspace_id before insert or update of workspace_id, user_id on music_queue for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists music_acquisitions_stamp_workspace_id on music_acquisitions;
create trigger music_acquisitions_stamp_workspace_id before insert or update of workspace_id, user_id on music_acquisitions for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists video_library_items_stamp_workspace_id on video_library_items;
create trigger video_library_items_stamp_workspace_id before insert or update of workspace_id, user_id on video_library_items for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists video_bookmarks_stamp_workspace_id on video_bookmarks;
create trigger video_bookmarks_stamp_workspace_id before insert or update of workspace_id, user_id on video_bookmarks for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists conversations_stamp_workspace_id on conversations;
create trigger conversations_stamp_workspace_id before insert or update of workspace_id, user_id on conversations for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists db_connections_stamp_workspace_id on db_connections;
create trigger db_connections_stamp_workspace_id before insert or update of workspace_id, user_id on db_connections for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists ssh_hosts_stamp_workspace_id on ssh_hosts;
create trigger ssh_hosts_stamp_workspace_id before insert or update of workspace_id, user_id on ssh_hosts for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists layouts_stamp_workspace_id on layouts;
create trigger layouts_stamp_workspace_id before insert or update of workspace_id, user_id on layouts for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists nodes_stamp_workspace_id on nodes;
create trigger nodes_stamp_workspace_id before insert or update of workspace_id, owner_id on nodes for each row execute function dockflow_private.stamp_workspace_id('owner_id');
drop trigger if exists search_chunks_stamp_workspace_id on search_chunks;
create trigger search_chunks_stamp_workspace_id before insert or update of workspace_id, user_id on search_chunks for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists audit_events_stamp_workspace_id on audit_events;
create trigger audit_events_stamp_workspace_id before insert or update of workspace_id, user_id on audit_events for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists outbox_events_stamp_workspace_id on outbox_events;
create trigger outbox_events_stamp_workspace_id before insert or update of workspace_id, user_id on outbox_events for each row execute function dockflow_private.stamp_workspace_id('user_id');

create schema if not exists dockflow_private;
grant usage on schema dockflow_private to public;

create or replace function dockflow_private.stamp_workspace_id_from_parent() returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  row_json jsonb := to_jsonb(new);
  parent_id text := row_json ->> tg_argv[1];
  fallback_owner_id text := case when tg_argv[2] = '' then null
    else row_json ->> tg_argv[2] end;
  derived_id uuid;
begin
  if parent_id is not null and parent_id <> '' then
    execute format('select workspace_id from public.%I where id = $1', tg_argv[0])
      into derived_id using parent_id::bigint;
    if derived_id is null then
      return new;
    end if;
    return jsonb_populate_record(new, jsonb_build_object('workspace_id', derived_id));
  end if;
  if fallback_owner_id is null or fallback_owner_id = '' then
    return new;
  end if;
  select w.id into derived_id from public.workspaces w
  where w.owner_id = fallback_owner_id and w.kind = 'personal' and w.deleted_at is null
  limit 1;
  if derived_id is null then
    insert into public.workspaces (id, owner_id, name, slug, kind)
    select gen_random_uuid(), fallback_owner_id, 'Personal',
      case when exists (
        select 1 from public.workspaces w
        where w.owner_id = fallback_owner_id and w.slug = 'personal'
      ) then 'personal-' || substr(md5(fallback_owner_id), 1, 8) else 'personal' end,
      'personal'
    on conflict do nothing;
    select w.id into derived_id from public.workspaces w
    where w.owner_id = fallback_owner_id and w.kind = 'personal' and w.deleted_at is null
    limit 1;
    if derived_id is not null then
      insert into public.workspace_members (workspace_id, user_id, role)
      values (derived_id, fallback_owner_id, 'owner')
      on conflict do nothing;
    end if;
  end if;
  if derived_id is null then
    return new;
  end if;
  return jsonb_populate_record(new, jsonb_build_object('workspace_id', derived_id));
end;
$$;

grant execute on function dockflow_private.stamp_workspace_id_from_parent() to public;
drop trigger if exists chat_messages_stamp_workspace_id on chat_messages;
create trigger chat_messages_stamp_workspace_id before insert or update of workspace_id, conversation_id on chat_messages for each row execute function dockflow_private.stamp_workspace_id_from_parent('conversations', 'conversation_id', '');
drop trigger if exists music_playlist_items_stamp_workspace_id on music_playlist_items;
create trigger music_playlist_items_stamp_workspace_id before insert or update of workspace_id, playlist_id on music_playlist_items for each row execute function dockflow_private.stamp_workspace_id_from_parent('music_playlists', 'playlist_id', '');
drop trigger if exists video_playlist_items_stamp_workspace_id on video_playlist_items;
create trigger video_playlist_items_stamp_workspace_id before insert or update of workspace_id, playlist_id on video_playlist_items for each row execute function dockflow_private.stamp_workspace_id_from_parent('video_playlists', 'playlist_id', '');
drop trigger if exists music_podcast_bookmarks_stamp_workspace_id on music_podcast_bookmarks;
create trigger music_podcast_bookmarks_stamp_workspace_id before insert or update of workspace_id, episode_id on music_podcast_bookmarks for each row execute function dockflow_private.stamp_workspace_id_from_parent('music_podcast_episodes', 'episode_id', '');
drop trigger if exists user_active_host_stamp_workspace_id on user_active_host;
create trigger user_active_host_stamp_workspace_id before insert or update of workspace_id, host_id, user_id on user_active_host for each row execute function dockflow_private.stamp_workspace_id_from_parent('ssh_hosts', 'host_id', 'user_id');
--> statement-breakpoint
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

--> statement-breakpoint
-- RLS enforcement refresh: re-apply the canonical enforcement SQL
-- (packages/server/src/db/rls-enforcement-sql.ts) so the panel-role
-- internal-table revoke and FORCE RLS cover doc_snapshots and the
-- tenant child tables this migration scopes. Idempotent and conditional
-- on the roles existing, exactly as 0013/0021.
do $$
declare
  me record;
begin
  select rolsuper, rolcreaterole into me from pg_roles where rolname = current_user;
  if me.rolsuper or me.rolcreaterole then
    if not exists (select from pg_roles where rolname = 'dockflow_migrator') then
      create role "dockflow_migrator" nologin;
    end if;
    if not exists (select from pg_roles where rolname = 'dockflow_app') then
      create role "dockflow_app" nologin;
    end if;
    if not exists (select from pg_roles where rolname = 'dockflow_panel') then
      create role "dockflow_panel" nologin;
    end if;
    alter role "dockflow_panel" nologin nocreatedb nocreaterole noreplication;
    if me.rolsuper then
      alter role "dockflow_migrator" nosuperuser nocreatedb nocreaterole noreplication bypassrls;
      alter role "dockflow_app" nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
      alter role "dockflow_panel" nosuperuser nobypassrls;
    else
      raise notice 'dockflow rls: not superuser, BYPASSRLS/NOBYPASSRLS attributes left for host provisioning (db:roles)';
    end if;
  else
    raise notice 'dockflow rls: % cannot create roles; host provisioning required (db:roles)', current_user;
  end if;
exception when insufficient_privilege then
  raise notice 'dockflow rls: role provisioning skipped (insufficient privilege); host provisioning required (db:roles)';
end $$;

do $$
begin
  if exists (select from pg_roles where rolname = 'dockflow_app') then
    execute format('grant connect on database %I to "dockflow_app"', current_database());
    grant usage on schema public to "dockflow_app";
    grant select, insert, update, delete on all tables in schema public to "dockflow_app";
    grant usage, select, update on all sequences in schema public to "dockflow_app";
    grant execute on all functions in schema public to "dockflow_app";
    if exists (select 1 from pg_namespace where nspname = 'dockflow_private') then
      grant usage on schema dockflow_private to "dockflow_app";
      grant execute on all functions in schema dockflow_private to "dockflow_app";
    end if;
  end if;
  if exists (select from pg_roles where rolname = 'dockflow_migrator') then
    execute format('grant connect, create on database %I to "dockflow_migrator"', current_database());
    grant usage, create on schema public to "dockflow_migrator";
  end if;
  if exists (select from pg_roles where rolname = 'dockflow_panel') then
    execute format('grant connect on database %I to "dockflow_panel"', current_database());
    grant usage, create on schema public to "dockflow_panel";
    grant select, insert, update, delete on all tables in schema public to "dockflow_panel";
    grant usage, select, update on all sequences in schema public to "dockflow_panel";
  end if;
exception when insufficient_privilege then
  raise notice 'dockflow rls: grants skipped (insufficient privilege); host provisioning required (db:roles)';
end $$;

do $$
begin
  revoke all on all tables in schema public from public;
  revoke create on schema public from public;
exception when insufficient_privilege then
  raise notice 'dockflow rls: public grant revoke skipped (insufficient privilege)';
end $$;

do $$
declare
  t text;
begin
  if exists (select from pg_roles where rolname = 'dockflow_panel') then
    for t in
      select tablename from pg_tables
       where schemaname = 'public' and tablename = any (array['account', 'audit_events', 'blender_scenes', 'browser_bookmarks', 'browser_downloads', 'browser_history', 'browser_sessions', 'cad_designs', 'chat_messages', 'clipboard_items', 'conversations', 'db_connections', 'diagrams', 'doc_snapshots', 'doc_updates', 'doc_versions', 'document_states', 'github_connections', 'keychain_items', 'keychain_vaults', 'layouts', 'music_acquisitions', 'music_history', 'music_playlists', 'music_podcast_bookmarks', 'music_podcast_episodes', 'music_podcasts', 'music_queue', 'music_stations', 'music_tracks', 'outbox_deliveries', 'outbox_events', 'pdf_annotations', 'presentations', 'session', 'sheet_workbooks', 'ssh_hosts', 'user', 'user_active_host', 'user_settings', 'verification', 'video_bookmarks', 'video_library_items', 'video_playlists'])
    loop
      execute format('revoke all on table public.%I from "dockflow_panel"', t);
    end loop;
  end if;
exception when insufficient_privilege then
  raise notice 'dockflow rls: panel internal-table revoke skipped (insufficient privilege)';
end $$;

do $$
declare
  creator text;
begin
  foreach creator in array array[current_user, 'dockflow_migrator', 'dockflow_panel'] loop
    if exists (select from pg_roles where rolname = creator)
       and (creator = current_user
            or exists (select from pg_roles where rolname = current_user and rolsuper)
            or case when exists (select from pg_roles where rolname = creator)
                    then pg_has_role(current_user, creator, 'member') else false end) then
      if exists (select from pg_roles where rolname = 'dockflow_app') then
        execute format(
          'alter default privileges for role %I in schema public grant select, insert, update, delete on tables to "dockflow_app"',
          creator);
        execute format(
          'alter default privileges for role %I in schema public grant usage, select, update on sequences to "dockflow_app"',
          creator);
        execute format(
          'alter default privileges for role %I in schema public grant execute on functions to "dockflow_app"',
          creator);
      end if;
      if exists (select from pg_roles where rolname = 'dockflow_panel') then
        execute format(
          'alter default privileges for role %I in schema public grant select, insert, update, delete on tables to "dockflow_panel"',
          creator);
        execute format(
          'alter default privileges for role %I in schema public grant usage, select, update on sequences to "dockflow_panel"',
          creator);
      end if;
    end if;
  end loop;
exception when insufficient_privilege then
  raise notice 'dockflow rls: default privileges skipped (insufficient privilege)';
end $$;

do $$
begin
  if exists (select from pg_roles where rolname = 'dockflow_app')
     and exists (select from pg_roles where rolname = 'dockflow_panel') then
    if not pg_has_role('dockflow_app', 'dockflow_panel', 'member') then
      grant "dockflow_panel" to "dockflow_app";
    end if;
  end if;

exception when insufficient_privilege then
  raise notice 'dockflow rls: panel membership grant skipped (insufficient privilege); host provisioning required (db:roles)';
end $$;

do $$
begin
  if exists (select from pg_tables where schemaname = 'public' and tablename = 'workspaces')
     and exists (select from pg_tables where schemaname = 'public' and tablename = 'workspace_members')
     and exists (select from pg_tables where schemaname = 'public' and tablename = 'workspace_invites') then
    drop policy if exists workspaces_owner_all on public.workspaces;
    create policy workspaces_owner_all on public.workspaces as permissive for all to public
      using (owner_id = nullif(current_setting('app.user_id', true), ''))
      with check (owner_id = nullif(current_setting('app.user_id', true), ''));
    drop policy if exists workspaces_owner_transfer on public.workspaces;
    create policy workspaces_owner_transfer on public.workspaces as permissive for update to public
      using (owner_id = nullif(current_setting('app.user_id', true), ''))
      with check (dockflow_private.has_workspace_role(id, owner_id, array['owner']));
    drop policy if exists workspaces_member_select on public.workspaces;
    create policy workspaces_member_select on public.workspaces as permissive for select to public
      using (dockflow_private.has_workspace_role(id, nullif(current_setting('app.user_id', true), ''), null));
    drop policy if exists workspace_members_self_select on public.workspace_members;
    create policy workspace_members_self_select on public.workspace_members as permissive for select to public
      using (user_id = nullif(current_setting('app.user_id', true), ''));
    drop policy if exists workspace_members_admin_all on public.workspace_members;
    create policy workspace_members_admin_all on public.workspace_members as permissive for all to public
      using (dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), array['owner', 'admin']))
      with check (dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), array['owner', 'admin']));
    drop policy if exists workspace_members_self_insert on public.workspace_members;
    create policy workspace_members_self_insert on public.workspace_members as permissive for insert to public
      with check (user_id = nullif(current_setting('app.user_id', true), '') and (
        exists (select 1 from public.workspaces w
                 where w.id = workspace_id and w.owner_id = nullif(current_setting('app.user_id', true), ''))
        or exists (select 1 from public.workspace_invites i
                    where i.workspace_id = workspace_members.workspace_id
                      and i.accepted_by = nullif(current_setting('app.user_id', true), '')
                      and i.accepted_at is not null)
      ));
    drop policy if exists workspace_invites_admin_all on public.workspace_invites;
    create policy workspace_invites_admin_all on public.workspace_invites as permissive for all to public
      using (dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), array['owner', 'admin']))
      with check (dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), array['owner', 'admin']));
    drop policy if exists workspace_invites_token_select on public.workspace_invites;
    create policy workspace_invites_token_select on public.workspace_invites as permissive for select to public
      using (token_hash = nullif(current_setting('app.invite_token_hash', true), ''));
    drop policy if exists workspace_invites_token_claim on public.workspace_invites;
    create policy workspace_invites_token_claim on public.workspace_invites as permissive for update to public
      using (token_hash = nullif(current_setting('app.invite_token_hash', true), ''))
      with check (token_hash = nullif(current_setting('app.invite_token_hash', true), ''));
  end if;
exception when insufficient_privilege then
  raise notice 'dockflow rls: policy recreation skipped (insufficient privilege); host provisioning required (db:roles)';
end $$;


do $$
declare
  me_super boolean;
begin
  select rolsuper into me_super from pg_roles where rolname = current_user;
  if exists (select from pg_roles where rolname = 'dockflow_app') then
    alter role "dockflow_app" set timezone = 'UTC';
    if me_super then
      alter role "dockflow_app" set log_min_duration_statement = '1000';
    end if;
  end if;
  if exists (select from pg_roles where rolname = 'dockflow_migrator') then
    alter role "dockflow_migrator" set timezone = 'UTC';
  end if;
exception when insufficient_privilege then
  raise notice 'dockflow rls: role settings skipped (insufficient privilege)';
end $$;

do $$
declare
  helper_bypasses boolean;
  t text;
begin
  select coalesce(bool_or(r.rolsuper or r.rolbypassrls), false) into helper_bypasses
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    join pg_roles r on r.oid = p.proowner
   where n.nspname = 'dockflow_private' and p.proname = 'has_workspace_role';
  if helper_bypasses then
    foreach t in array array['workspaces', 'workspace_members', 'workspace_invites'] loop
      if exists (select from pg_tables where schemaname = 'public' and tablename = t) then
        execute format('alter table public.%I enable row level security', t);
        execute format('alter table public.%I force row level security', t);
      end if;
    end loop;
  else
    raise notice 'dockflow rls: FORCE skipped until the membership helper is owned by a BYPASSRLS role (db:roles transfers ownership to the migrator)';
  end if;
exception when insufficient_privilege then
  raise notice 'dockflow rls: FORCE skipped (insufficient privilege); host provisioning required (db:roles)';
end $$;
