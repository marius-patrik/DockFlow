-- expand: tenant-table RLS policies on the 24 contract tables (rows 9/47).
-- workspace_id is NOT NULL on every contract table (migration 0027), so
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
  foreach t in array array['diagrams', 'illustrator_documents', 'presentations', 'sheet_workbooks', 'blender_scenes', 'cad_designs', 'document_states', 'music_playlists', 'video_playlists', 'music_tracks', 'music_podcasts', 'music_podcast_episodes', 'music_stations', 'music_history', 'music_queue', 'music_acquisitions', 'video_library_items', 'video_bookmarks', 'conversations', 'db_connections', 'ssh_hosts', 'layouts', 'nodes', 'search_chunks'] loop
    if exists (select from pg_tables where schemaname = 'public' and tablename = t) then
      execute format('alter table public.%I enable row level security', t);
      execute format('drop policy if exists %I on public.%I', t || '_tenant_member_all', t);
      execute format(
        'create policy %I on public.%I as permissive for all to public using (%s) with check (%s)',
        t || '_tenant_member_all', t, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
    end if;
  end loop;
end $$;
