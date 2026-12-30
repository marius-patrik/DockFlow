-- contract: Postgres namespaces app/auth/system (database.md §1).
-- Every table moves out of public into its privilege-boundary
-- namespace (app = tenant/product, auth = identity/credentials,
-- system = audit/outbox/jobs/search/idempotency/MCP tokens);
-- dockflow_private keeps the SECURITY DEFINER helpers. The previous
-- app version qualifies nothing and pins no search_path, so it
-- cannot read the moved tables: migration and code ship together
-- (serving host applies both in one update; db:push runs the same
-- convergence before its push). SQL below is verbatim
-- namespaceSql(DEFAULT_RLS_ROLE_NAMES) from
-- packages/server/src/db/namespace-sql.ts, then the helper/stamp/
-- RLS builders recreated with namespace qualifications (bodies
-- created before the move still name public.* tables);
-- media_assets stamp trigger + tenant policy land in 0059.
create schema if not exists app;
create schema if not exists auth;
create schema if not exists system;
SET search_path = app, auth, system, public, pg_temp;--> statement-breakpoint
revoke create on schema public from public;
revoke create on schema app from public;
revoke all on schema auth from public;
revoke all on schema system from public;
grant usage on schema app to public;

do $$
declare
  pair record;
begin
  for pair in select * from (values ('account', 'auth'), ('audit_events', 'system'), ('blender_scenes', 'app'), ('blobs', 'app'), ('browser_bookmarks', 'app'), ('browser_downloads', 'app'), ('browser_history', 'app'), ('browser_sessions', 'app'), ('cad_designs', 'app'), ('chat_messages', 'app'), ('clipboard_items', 'app'), ('conversation_participants', 'app'), ('conversations', 'app'), ('db_connections', 'app'), ('db_export_schedules', 'app'), ('diagrams', 'app'), ('doc_snapshots', 'app'), ('doc_updates', 'app'), ('doc_versions', 'app'), ('document_states', 'app'), ('file_versions', 'app'), ('github_connections', 'auth'), ('host_capability_grants', 'app'), ('idempotency_keys', 'system'), ('illustrator_documents', 'app'), ('jobs', 'system'), ('keychain_items', 'app'), ('keychain_shares', 'app'), ('keychain_vaults', 'app'), ('layouts', 'app'), ('mcp_tokens', 'system'), ('media_assets', 'app'), ('media_derivatives', 'app'), ('music_acquisitions', 'app'), ('music_blocks', 'app'), ('music_follows', 'app'), ('music_history', 'app'), ('music_playlist_items', 'app'), ('music_playlists', 'app'), ('music_podcast_bookmarks', 'app'), ('music_podcast_episodes', 'app'), ('music_podcasts', 'app'), ('music_queue', 'app'), ('music_reports', 'app'), ('music_share_comments', 'app'), ('music_share_likes', 'app'), ('music_shares', 'app'), ('music_social_profiles', 'app'), ('music_stations', 'app'), ('music_tracks', 'app'), ('node_shares', 'app'), ('nodes', 'app'), ('oauth_authorization_codes', 'auth'), ('oauth_clients', 'auth'), ('oauth_grants', 'auth'), ('oauth_refresh_tokens', 'auth'), ('outbox_deliveries', 'system'), ('outbox_events', 'system'), ('passkey', 'auth'), ('pdf_annotations', 'app'), ('plugin_scope_state', 'app'), ('presentations', 'app'), ('search_chunks', 'system'), ('service_keys', 'auth'), ('session', 'auth'), ('share_links', 'app'), ('sheet_workbooks', 'app'), ('ssh_hosts', 'app'), ('two_factor', 'auth'), ('user', 'auth'), ('user_active_host', 'app'), ('user_settings', 'app'), ('verification', 'auth'), ('video_bookmarks', 'app'), ('video_library_items', 'app'), ('video_playlist_items', 'app'), ('video_playlists', 'app'), ('workspace_invites', 'app'), ('workspace_members', 'app'), ('workspaces', 'app')) as v(tablename, namespace) loop
    if exists (select from pg_tables where schemaname = 'public' and tablename = pair.tablename)
       and not exists (select from pg_tables where schemaname = pair.namespace and tablename = pair.tablename) then
      execute format('alter table public.%I set schema %I', pair.tablename, pair.namespace);
    end if;
  end loop;
end $$;

do $$
declare
  fn record;
begin
  for fn in
    select n.nspname as schema_name, p.proname as function_name,
           pg_get_function_identity_arguments(p.oid) as args
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'dockflow_private' or p.proname like 'dockflow_%'
  loop
    execute format('alter function %I.%I(%s) set search_path = app, auth, system, public, pg_temp',
                   fn.schema_name, fn.function_name, fn.args);
  end loop;
exception when insufficient_privilege then
  raise notice 'dockflow namespaces: function search_path skipped (insufficient privilege)';
end $$;

do $$
begin
  if exists (select from pg_roles where rolname = 'dockflow_migrator') then
    execute 'alter schema app owner to "dockflow_migrator"';
    execute 'alter schema auth owner to "dockflow_migrator"';
    execute 'alter schema system owner to "dockflow_migrator"';
    execute 'grant all on schema app, auth, system to "dockflow_migrator"';
    execute 'alter role "dockflow_migrator" set search_path = app, auth, system, public, pg_temp';
  end if;
  if exists (select from pg_roles where rolname = 'dockflow_app') then
    execute 'grant usage on schema app, auth, system to "dockflow_app"';
    execute 'grant select, insert, update, delete on all tables in schema app, auth, system to "dockflow_app"';
    execute 'grant usage, select on all sequences in schema app, auth, system to "dockflow_app"';
    execute 'alter role "dockflow_app" set search_path = app, auth, system, public, pg_temp';
  end if;
  if exists (select from pg_roles where rolname = 'dockflow_panel') then
    execute 'grant usage on schema app to "dockflow_panel"';
    execute 'revoke all on schema auth from "dockflow_panel"';
    execute 'revoke all on schema system from "dockflow_panel"';
    execute 'alter role "dockflow_panel" set search_path = app, public, pg_temp';
  end if;
exception when insufficient_privilege then
  raise notice 'dockflow namespaces: role grants skipped (insufficient privilege); host provisioning required (db:roles)';
end $$;
--> statement-breakpoint
create schema if not exists dockflow_private;
grant usage on schema dockflow_private to public;

create or replace function dockflow_private.has_workspace_role(
  p_workspace_id uuid,
  p_user_id text,
  p_roles text[]
) returns boolean
language plpgsql
stable
security definer
set search_path = app, auth, system, public, pg_temp
as $$
begin
  if p_workspace_id is null or p_user_id is null or p_user_id = '' then
    return false;
  end if;
  return exists (
    select 1 from app.workspace_members m
    where m.workspace_id = p_workspace_id
      and m.user_id = p_user_id
      and (p_roles is null or m.role = any (p_roles))
  );
end;
$$;

grant execute on function dockflow_private.has_workspace_role(uuid, text, text[]) to public;

-- Share-path helpers (db/share-rls-sql.ts, migration 0041): CAD
-- collaboration state lives in the hidden '__collab__:<designId>'
-- cad_designs row, so the share policies need the design a row
-- belongs to and the principal's share/link role on it without a
-- policy subquery on cad_designs itself (recursion). Same
-- SECURITY DEFINER shape: returns only an id/role/owner, never
-- row data. Malformed hidden-row names (user-controlled design
-- names) resolve to the row's own id, never a cast error.
create or replace function dockflow_private.cad_row_design_id(
  p_id integer,
  p_name text
) returns integer
language sql
immutable
as $$
  select case
    when p_name ~ '^__collab__:[0-9]+$' then substring(p_name from 12)::integer
    when p_name ~ '^__version__:[0-9]+:[0-9]+$'
      then split_part(substring(p_name from 13), ':', 1)::integer
    else p_id
  end;
$$;

create or replace function dockflow_private.cad_design_owner(
  p_design_id integer
) returns text
language plpgsql
stable
security definer
set search_path = app, auth, system, public, pg_temp
as $$
begin
  return (select d.user_id from app.cad_designs d where d.id = p_design_id);
end;
$$;

create or replace function dockflow_private.cad_row_owner(
  p_id integer
) returns text
language plpgsql
stable
security definer
set search_path = app, auth, system, public, pg_temp
as $$
begin
  return (select d.user_id from app.cad_designs d where d.id = p_id);
end;
$$;

create or replace function dockflow_private.cad_row_workspace(
  p_id integer
) returns uuid
language plpgsql
stable
security definer
set search_path = app, auth, system, public, pg_temp
as $$
begin
  return (select d.workspace_id from app.cad_designs d where d.id = p_id);
end;
$$;

-- Effective share role: owner is admin, else the share matched by
-- user id or account email (cadCollabRoleFor), else null.
create or replace function dockflow_private.cad_share_role(
  p_design_id integer,
  p_user_id text
) returns text
language plpgsql
stable
security definer
set search_path = app, auth, system, public, pg_temp
as $$
declare
  v_owner text;
  v_email text;
  v_role text;
begin
  if p_design_id is null or p_user_id is null or p_user_id = '' then
    return null;
  end if;
  select d.user_id into v_owner from app.cad_designs d where d.id = p_design_id;
  if v_owner is null then
    return null;
  end if;
  if v_owner = p_user_id then
    return 'admin';
  end if;
  select lower(u.email) into v_email from auth."user" u where u.id = p_user_id;
  select s ->> 'role' into v_role
  from app.cad_designs c,
       jsonb_array_elements(
         case when jsonb_typeof(c.document -> 'shares') = 'array'
              then c.document -> 'shares' else '[]'::jsonb end) s
  where c.name = '__collab__:' || p_design_id::text
    and (s ->> 'userId' = p_user_id
         or (v_email is not null and lower(s ->> 'email') = v_email))
  limit 1;
  return case when v_role in ('view', 'comment', 'edit', 'admin') then v_role else null end;
end;
$$;

-- Live share-link role for a presented token hash: revoked and
-- expired links admit nothing. Password verdicts stay in the
-- guest procedure, the only surface returning guest data.
create or replace function dockflow_private.cad_link_role(
  p_design_id integer,
  p_token_hash text
) returns text
language plpgsql
stable
security definer
set search_path = app, auth, system, public, pg_temp
as $$
declare
  v_role text;
begin
  if p_design_id is null or p_token_hash is null or p_token_hash = '' then
    return null;
  end if;
  select l ->> 'role' into v_role
  from app.cad_designs c,
       jsonb_array_elements(
         case when jsonb_typeof(c.document -> 'links') = 'array'
              then c.document -> 'links' else '[]'::jsonb end) l
  where c.name = '__collab__:' || p_design_id::text
    and l ->> 'tokenHash' = p_token_hash
    and (l ->> 'revokedAt') is null
    and ((l ->> 'expiresAt') is null or (l ->> 'expiresAt')::timestamptz > now())
  limit 1;
  return case when v_role in ('view', 'comment') then v_role else null end;
end;
$$;

grant execute on function dockflow_private.cad_row_design_id(integer, text) to public;
grant execute on function dockflow_private.cad_design_owner(integer) to public;
grant execute on function dockflow_private.cad_row_owner(integer) to public;
grant execute on function dockflow_private.cad_row_workspace(integer) to public;
grant execute on function dockflow_private.cad_share_role(integer, text) to public;
grant execute on function dockflow_private.cad_link_role(integer, text) to public;
--> statement-breakpoint
create schema if not exists dockflow_private;
grant usage on schema dockflow_private to public;

create or replace function dockflow_private.stamp_workspace_id() returns trigger
language plpgsql
security definer
set search_path = app, auth, system, public, pg_temp
as $$
declare
  row_json jsonb := to_jsonb(new);
  row_owner_id text := row_json ->> tg_argv[0];
  personal_id uuid;
begin
  if row_json ->> 'workspace_id' is not null or row_owner_id is null or row_owner_id = '' then
    return new;
  end if;
  select w.id into personal_id from app.workspaces w
  where w.owner_id = row_owner_id and w.kind = 'personal' and w.deleted_at is null
  limit 1;
  if personal_id is null then
    insert into app.workspaces (id, owner_id, name, slug, kind)
    select gen_random_uuid(), row_owner_id, 'Personal',
      case when exists (
        select 1 from app.workspaces w
        where w.owner_id = row_owner_id and w.slug = 'personal'
      ) then 'personal-' || substr(md5(row_owner_id), 1, 8) else 'personal' end,
      'personal'
    on conflict do nothing;
    select w.id into personal_id from app.workspaces w
    where w.owner_id = row_owner_id and w.kind = 'personal' and w.deleted_at is null
    limit 1;
    if personal_id is not null then
      insert into app.workspace_members (workspace_id, user_id, role)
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
drop trigger if exists db_export_schedules_stamp_workspace_id on db_export_schedules;
create trigger db_export_schedules_stamp_workspace_id before insert or update of workspace_id, user_id on db_export_schedules for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists audit_events_stamp_workspace_id on audit_events;
create trigger audit_events_stamp_workspace_id before insert or update of workspace_id, user_id on audit_events for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists outbox_events_stamp_workspace_id on outbox_events;
create trigger outbox_events_stamp_workspace_id before insert or update of workspace_id, user_id on outbox_events for each row execute function dockflow_private.stamp_workspace_id('user_id');

create schema if not exists dockflow_private;
grant usage on schema dockflow_private to public;

create or replace function dockflow_private.stamp_workspace_id_from_parent() returns trigger
language plpgsql
security definer
set search_path = app, auth, system, public, pg_temp
as $$
declare
  row_json jsonb := to_jsonb(new);
  parent_id text := row_json ->> tg_argv[1];
  fallback_owner_id text := case when tg_argv[2] = '' then null
    else row_json ->> tg_argv[2] end;
  derived_id uuid;
  parent_found boolean;
begin
  if parent_id is not null and parent_id <> '' then
    execute format('select workspace_id, true from %I where id = $1', tg_argv[0])
      into derived_id, parent_found using parent_id::bigint;
    if not coalesce(parent_found, false) then
      return new;
    end if;
    return jsonb_populate_record(new, jsonb_build_object('workspace_id', derived_id));
  end if;
  if fallback_owner_id is null or fallback_owner_id = '' then
    return new;
  end if;
  select w.id into derived_id from app.workspaces w
  where w.owner_id = fallback_owner_id and w.kind = 'personal' and w.deleted_at is null
  limit 1;
  if derived_id is null then
    insert into app.workspaces (id, owner_id, name, slug, kind)
    select gen_random_uuid(), fallback_owner_id, 'Personal',
      case when exists (
        select 1 from app.workspaces w
        where w.owner_id = fallback_owner_id and w.slug = 'personal'
      ) then 'personal-' || substr(md5(fallback_owner_id), 1, 8) else 'personal' end,
      'personal'
    on conflict do nothing;
    select w.id into derived_id from app.workspaces w
    where w.owner_id = fallback_owner_id and w.kind = 'personal' and w.deleted_at is null
    limit 1;
    if derived_id is not null then
      insert into app.workspace_members (workspace_id, user_id, role)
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
drop trigger if exists outbox_deliveries_stamp_workspace_id on outbox_deliveries;
create trigger outbox_deliveries_stamp_workspace_id before insert or update of workspace_id, event_id on outbox_deliveries for each row execute function dockflow_private.stamp_workspace_id_from_parent('outbox_events', 'event_id', '');

create or replace function dockflow_private.propagate_workspace_id_to_children() returns trigger
language plpgsql
security definer
set search_path = app, auth, system, public, pg_temp
as $$
begin
  if new.workspace_id is distinct from old.workspace_id then
    execute format('update %I set workspace_id = $1 where %I = $2', tg_argv[0], tg_argv[1])
      using new.workspace_id, new.id;
  end if;
  return new;
end;
$$;

grant execute on function dockflow_private.propagate_workspace_id_to_children() to public;
drop trigger if exists outbox_events_propagate_workspace_id_to_outbox_deliveries on outbox_events;
create trigger outbox_events_propagate_workspace_id_to_outbox_deliveries after update of workspace_id on outbox_events for each row execute function dockflow_private.propagate_workspace_id_to_children('outbox_deliveries', 'event_id');
--> statement-breakpoint
do $$
declare
  t text;
begin
  foreach t in array array['diagrams', 'illustrator_documents', 'presentations', 'sheet_workbooks', 'blender_scenes', 'cad_designs', 'document_states', 'music_playlists', 'video_playlists', 'music_tracks', 'music_podcasts', 'music_podcast_episodes', 'music_stations', 'music_history', 'music_queue', 'music_acquisitions', 'video_library_items', 'video_bookmarks', 'conversations', 'db_connections', 'ssh_hosts', 'layouts', 'nodes', 'search_chunks', 'db_export_schedules'] loop
    if exists (select from pg_tables where schemaname = 'app' and tablename = t) then
      execute format('alter table app.%I enable row level security', t);
      execute format('drop policy if exists %I on app.%I', t || '_tenant_member_all', t);
      execute format(
        'create policy %I on app.%I as permissive for all to public using (%s) with check (%s)',
        t || '_tenant_member_all', t, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
    end if;
  end loop;
end $$;
--> statement-breakpoint
do $$
begin
  if exists (select from pg_tables where schemaname = 'system' and tablename = 'audit_events') then
    execute 'alter table system.audit_events enable row level security';
    execute 'drop policy if exists audit_events_member_or_system_all on system.audit_events';
    execute format(
      'create policy audit_events_member_or_system_all on system.audit_events as permissive for all to public using (%s) with check (%s)',
      $expr$(select nullif(current_setting('app.system_actor', true), '')) = 'on' or ((workspace_id is not null and dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))) or (workspace_id is null and user_id is not null and user_id = nullif(current_setting('app.user_id', true), '')))$expr$, $expr$(select nullif(current_setting('app.system_actor', true), '')) = 'on' or ((workspace_id is not null and dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))) or (workspace_id is null and user_id is not null and user_id = nullif(current_setting('app.user_id', true), '')))$expr$);
  end if;
  if exists (select from pg_tables where schemaname = 'system' and tablename = 'outbox_events') then
    execute 'alter table system.outbox_events enable row level security';
    execute 'drop policy if exists outbox_events_member_or_system_all on system.outbox_events';
    execute format(
      'create policy outbox_events_member_or_system_all on system.outbox_events as permissive for all to public using (%s) with check (%s)',
      $expr$(select nullif(current_setting('app.system_actor', true), '')) = 'on' or ((workspace_id is not null and dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))) or (workspace_id is null and user_id is not null and user_id = nullif(current_setting('app.user_id', true), '')))$expr$, $expr$(select nullif(current_setting('app.system_actor', true), '')) = 'on' or ((workspace_id is not null and dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))) or (workspace_id is null and user_id is not null and user_id = nullif(current_setting('app.user_id', true), '')))$expr$);
  end if;
  if exists (select from pg_tables where schemaname = 'system' and tablename = 'outbox_deliveries') then
    execute 'alter table system.outbox_deliveries enable row level security';
    execute 'drop policy if exists outbox_deliveries_member_or_system_all on system.outbox_deliveries';
    execute format(
      'create policy outbox_deliveries_member_or_system_all on system.outbox_deliveries as permissive for all to public using (%s) with check (%s)',
      $expr$(select nullif(current_setting('app.system_actor', true), '')) = 'on' or exists (select 1 from system.outbox_events e where e.id = outbox_deliveries.event_id and ((e.workspace_id is not null and dockflow_private.has_workspace_role(e.workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or e.workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))) or (e.workspace_id is null and e.user_id is not null and e.user_id = nullif(current_setting('app.user_id', true), ''))))$expr$, $expr$(select nullif(current_setting('app.system_actor', true), '')) = 'on' or exists (select 1 from system.outbox_events e where e.id = outbox_deliveries.event_id and ((e.workspace_id is not null and dockflow_private.has_workspace_role(e.workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or e.workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))) or (e.workspace_id is null and e.user_id is not null and e.user_id = nullif(current_setting('app.user_id', true), ''))))$expr$);
  end if;
end $$;
--> statement-breakpoint
do $$
begin
  if exists (select from pg_tables where schemaname = 'app' and tablename = 'cad_designs') then
    execute 'alter table app.cad_designs enable row level security';
    execute 'drop policy if exists cad_designs_share_select on app.cad_designs';
    execute format(
      'create policy cad_designs_share_select on app.cad_designs as permissive for select to public using (%s)',
      $expr$((dockflow_private.cad_share_role(dockflow_private.cad_row_design_id(id, name), nullif(current_setting('app.user_id', true), ''))) is not null or ((dockflow_private.cad_link_role(dockflow_private.cad_row_design_id(id, name), nullif(current_setting('app.share_token_hash', true), ''))) is not null and not (name ~ '^__version__:[0-9]+:[0-9]+$'))) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
    execute 'drop policy if exists cad_designs_share_update on app.cad_designs';
    execute format(
      'create policy cad_designs_share_update on app.cad_designs as permissive for update to public using (%s) with check (%s)',
      $expr$(((name ~ '^__collab__:[0-9]+$') and (dockflow_private.cad_share_role(dockflow_private.cad_row_design_id(id, name), nullif(current_setting('app.user_id', true), ''))) in ('comment', 'edit', 'admin')) or ((name ~ '^__version__:[0-9]+:[0-9]+$') and (dockflow_private.cad_share_role(dockflow_private.cad_row_design_id(id, name), nullif(current_setting('app.user_id', true), ''))) = 'admin') or (not (name ~ '^__collab__:[0-9]+$') and not (name ~ '^__version__:[0-9]+:[0-9]+$') and (dockflow_private.cad_share_role(dockflow_private.cad_row_design_id(id, name), nullif(current_setting('app.user_id', true), ''))) in ('edit', 'admin'))) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$, $expr$(((name ~ '^__collab__:[0-9]+$') and (dockflow_private.cad_share_role(dockflow_private.cad_row_design_id(id, name), nullif(current_setting('app.user_id', true), ''))) in ('comment', 'edit', 'admin')) or ((name ~ '^__version__:[0-9]+:[0-9]+$') and (dockflow_private.cad_share_role(dockflow_private.cad_row_design_id(id, name), nullif(current_setting('app.user_id', true), ''))) = 'admin') or (not (name ~ '^__collab__:[0-9]+$') and not (name ~ '^__version__:[0-9]+:[0-9]+$') and (dockflow_private.cad_share_role(dockflow_private.cad_row_design_id(id, name), nullif(current_setting('app.user_id', true), ''))) in ('edit', 'admin'))) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid)) and user_id = dockflow_private.cad_row_owner(id) and workspace_id = dockflow_private.cad_row_workspace(id)$expr$);
    execute 'drop policy if exists cad_designs_share_insert on app.cad_designs';
    execute format(
      'create policy cad_designs_share_insert on app.cad_designs as permissive for insert to public with check (%s)',
      $expr$(((name ~ '^__collab__:[0-9]+$') and (dockflow_private.cad_share_role(dockflow_private.cad_row_design_id(id, name), nullif(current_setting('app.user_id', true), ''))) = 'admin') or ((name ~ '^__version__:[0-9]+:[0-9]+$') and (dockflow_private.cad_share_role(dockflow_private.cad_row_design_id(id, name), nullif(current_setting('app.user_id', true), ''))) in ('edit', 'admin'))) and user_id = dockflow_private.cad_design_owner(dockflow_private.cad_row_design_id(id, name)) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
  end if;
end $$;
--> statement-breakpoint
do $$
begin
if exists (select from pg_tables where schemaname = 'app' and tablename = 'conversation_participants') then
  execute 'alter table app.conversation_participants enable row level security';
  execute 'drop policy if exists conversation_participants_tenant_member_all on app.conversation_participants';
  execute format('create policy conversation_participants_tenant_member_all on app.conversation_participants as permissive for all to public using (%s) with check (%s)', $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
end if;
if exists (select from pg_tables where schemaname = 'app' and tablename = 'conversation_participants') then
  execute 'alter table app.conversation_participants enable row level security';
  execute 'drop policy if exists conversation_participants_self_select on app.conversation_participants';
  execute format('create policy conversation_participants_self_select on app.conversation_participants as permissive for select to public using (%s)', $expr$user_id = nullif(current_setting('app.user_id', true), '')$expr$);
end if;
if exists (select from pg_tables where schemaname = 'app' and tablename = 'conversation_participants') then
  execute 'alter table app.conversation_participants enable row level security';
  execute 'drop policy if exists conversation_participants_self_update on app.conversation_participants';
  execute format('create policy conversation_participants_self_update on app.conversation_participants as permissive for update to public using (%s) with check (%s)', $expr$user_id = nullif(current_setting('app.user_id', true), '')$expr$, $expr$user_id = nullif(current_setting('app.user_id', true), '')$expr$);
end if;
if exists (select from pg_tables where schemaname = 'app' and tablename = 'node_shares') then
  execute 'alter table app.node_shares enable row level security';
  execute 'drop policy if exists node_shares_tenant_member_all on app.node_shares';
  execute format('create policy node_shares_tenant_member_all on app.node_shares as permissive for all to public using (%s) with check (%s)', $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
end if;
if exists (select from pg_tables where schemaname = 'app' and tablename = 'node_shares') then
  execute 'alter table app.node_shares enable row level security';
  execute 'drop policy if exists node_shares_subject_select on app.node_shares';
  execute format('create policy node_shares_subject_select on app.node_shares as permissive for select to public using (%s)', $expr$subject_user_id = nullif(current_setting('app.user_id', true), '') or dockflow_private.has_workspace_role(subject_workspace_id, nullif(current_setting('app.user_id', true), ''), null)$expr$);
end if;
if exists (select from pg_tables where schemaname = 'app' and tablename = 'share_links') then
  execute 'alter table app.share_links enable row level security';
  execute 'drop policy if exists share_links_tenant_member_all on app.share_links';
  execute format('create policy share_links_tenant_member_all on app.share_links as permissive for all to public using (%s) with check (%s)', $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
end if;
if exists (select from pg_tables where schemaname = 'app' and tablename = 'share_links') then
  execute 'alter table app.share_links enable row level security';
  execute 'drop policy if exists share_links_token_select on app.share_links';
  execute format('create policy share_links_token_select on app.share_links as permissive for select to public using (%s)', $expr$token_hash = nullif(current_setting('app.share_token_hash', true), '')$expr$);
end if;
end $$;
