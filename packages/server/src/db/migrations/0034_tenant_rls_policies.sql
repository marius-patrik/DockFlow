-- expand: tenant-table RLS policies on the 25 contract tables (rows 9/47).
-- workspace_id is NOT NULL on every contract table (migration 0033), so
-- each row names exactly one workspace. ENABLE row level security plus
-- a FOR ALL policy requiring app.user_id membership of the row's
-- workspace (SECURITY DEFINER helper, migration 0009) and, when
-- app.workspace_id is set, pinning rows to that workspace (shard key).
-- Unset app.user_id fails closed under a non-owner role. No FORCE yet:
-- the owner connection current writers use keeps bypassing until the
-- host role flip (db:roles) and per-transaction GUC wiring land
-- together; forcing first would deny writers that set no GUC.
-- audit_events/outbox_events stay policy-free here: system rows carry
-- a null workspace and get their audited system path separately.
-- Verbatim from packages/server/src/db/tenant-rls-sql.ts (db:push
-- applies the same SQL); replay-safe.
do $$
declare
  t text;
begin
  foreach t in array array['diagrams', 'illustrator_documents', 'presentations', 'sheet_workbooks', 'blender_scenes', 'cad_designs', 'document_states', 'music_playlists', 'video_playlists', 'music_tracks', 'music_podcasts', 'music_podcast_episodes', 'music_stations', 'music_history', 'music_queue', 'music_acquisitions', 'video_library_items', 'video_bookmarks', 'conversations', 'db_connections', 'ssh_hosts', 'layouts', 'nodes', 'search_chunks', 'db_export_schedules'] loop
    if exists (select from pg_tables where schemaname = 'public' and tablename = t) then
      execute format('alter table public.%I enable row level security', t);
      execute format('drop policy if exists %I on public.%I', t || '_tenant_member_all', t);
      execute format(
        'create policy %I on public.%I as permissive for all to public using (%s) with check (%s)',
        t || '_tenant_member_all', t, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
    end if;
  end loop;
end $$;
--> statement-breakpoint
-- RLS enforcement refresh: re-apply the canonical enforcement SQL
-- (packages/server/src/db/rls-enforcement-sql.ts) so the panel-role
-- internal-table revoke and FORCE RLS cover db_export_schedules
-- (0032) beside the tenant tables this migration scopes. Idempotent
-- and conditional on the roles existing, exactly as 0013/0021/0029.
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
       where schemaname = 'public' and tablename = any (array['account', 'audit_events', 'blender_scenes', 'browser_bookmarks', 'browser_downloads', 'browser_history', 'browser_sessions', 'cad_designs', 'chat_messages', 'clipboard_items', 'conversations', 'db_connections', 'db_export_schedules', 'diagrams', 'doc_snapshots', 'doc_updates', 'doc_versions', 'document_states', 'github_connections', 'keychain_items', 'keychain_vaults', 'layouts', 'music_acquisitions', 'music_history', 'music_playlists', 'music_podcast_bookmarks', 'music_podcast_episodes', 'music_podcasts', 'music_queue', 'music_stations', 'music_tracks', 'outbox_deliveries', 'outbox_events', 'pdf_annotations', 'presentations', 'session', 'sheet_workbooks', 'ssh_hosts', 'user', 'user_active_host', 'user_settings', 'verification', 'video_bookmarks', 'video_library_items', 'video_playlists'])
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
