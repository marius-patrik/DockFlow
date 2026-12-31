import { AUTH_TABLES, SYSTEM_TABLES } from './namespaces';
import type { RlsRoleNames } from './rls-enforcement-sql';

/**
 * Postgres namespaces (database.md §1, migration 0064): `app`
 * (tenant/product), `auth` (identity/credentials) and `system`
 * (audit/outbox/jobs/search/idempotency/MCP tokens) as privilege
 * boundaries; nothing app-owned stays in `public`.
 * `dockflow_private` keeps the SECURITY DEFINER RLS helpers.
 *
 * Idempotent convergence, run by migration 0064 verbatim and by
 * `db:push` before the push (so a push against a pre-namespace
 * database moves its tables first instead of creating empty
 * duplicates in the new schemas) and after it (grants for tables
 * the push just created):
 *
 * 1. Create the three schemas; revoke CREATE/USAGE from PUBLIC on
 *    `auth`/`system` and CREATE on `app`/`public`, so only the
 *    migrator can create objects and raw panel SQL cannot name an
 *    auth/system table.
 * 2. Move every registry table still in `public` to its namespace
 *    (`ALTER TABLE ... SET SCHEMA` carries indexes, FKs, RLS
 *    policies, triggers and owned sequences with it).
 * 3. Grants when the separated roles exist: app role USAGE on all
 *    three (never CREATE) + DML on all tables/sequences; panel
 *    role USAGE on `app` only; migrator owns the schemas.
 *    Default privileges mirror the grants for future tables.
 * 4. Pin `search_path = app, auth, system, public, pg_temp` on the
 *    separated roles and on every `dockflow_private`/`dockflow_*`
 *    function, so unqualified raw SQL resolves identically in
 *    sessions, triggers and SECURITY DEFINER helpers.
 *
 * The registry below is pinned against the Drizzle schema scan by
 * `.dev/tests/unit/db-namespaces.test.ts`: a new table that is not
 * classified here fails that gate instead of landing in `public`.
 */
export const NAMESPACE_TABLES: readonly { table: string; namespace: 'app' | 'auth' | 'system' }[] =
  [
    { table: 'account', namespace: 'auth' },
    { table: 'audit_events', namespace: 'system' },
    { table: 'blender_scenes', namespace: 'app' },
    { table: 'blobs', namespace: 'app' },
    { table: 'browser_bookmarks', namespace: 'app' },
    { table: 'browser_downloads', namespace: 'app' },
    { table: 'browser_history', namespace: 'app' },
    { table: 'browser_sessions', namespace: 'app' },
    { table: 'cad_designs', namespace: 'app' },
    { table: 'cad_projects', namespace: 'app' },
    { table: 'chat_messages', namespace: 'app' },
    { table: 'clipboard_items', namespace: 'app' },
    { table: 'conversation_participants', namespace: 'app' },
    { table: 'conversations', namespace: 'app' },
    { table: 'db_connections', namespace: 'app' },
    { table: 'db_export_schedules', namespace: 'app' },
    { table: 'diagrams', namespace: 'app' },
    { table: 'doc_snapshots', namespace: 'app' },
    { table: 'doc_updates', namespace: 'app' },
    { table: 'doc_versions', namespace: 'app' },
    { table: 'document_states', namespace: 'app' },
    { table: 'documents', namespace: 'app' },
    { table: 'file_versions', namespace: 'app' },
    { table: 'git_refs', namespace: 'app' },
    { table: 'git_repos', namespace: 'app' },
    { table: 'github_connections', namespace: 'auth' },
    { table: 'host_capability_grants', namespace: 'app' },
    { table: 'idempotency_keys', namespace: 'system' },
    { table: 'illustrator_documents', namespace: 'app' },
    { table: 'jobs', namespace: 'system' },
    { table: 'keychain_items', namespace: 'app' },
    { table: 'keychain_shares', namespace: 'app' },
    { table: 'keychain_vaults', namespace: 'app' },
    { table: 'layouts', namespace: 'app' },
    { table: 'mcp_tokens', namespace: 'system' },
    { table: 'media_assets', namespace: 'app' },
    { table: 'media_derivatives', namespace: 'app' },
    { table: 'music_acquisitions', namespace: 'app' },
    { table: 'music_blocks', namespace: 'app' },
    { table: 'music_follows', namespace: 'app' },
    { table: 'music_history', namespace: 'app' },
    { table: 'music_playlist_items', namespace: 'app' },
    { table: 'music_playlists', namespace: 'app' },
    { table: 'music_podcast_bookmarks', namespace: 'app' },
    { table: 'music_podcast_episodes', namespace: 'app' },
    { table: 'music_podcasts', namespace: 'app' },
    { table: 'music_queue', namespace: 'app' },
    { table: 'music_reports', namespace: 'app' },
    { table: 'music_share_comments', namespace: 'app' },
    { table: 'music_share_likes', namespace: 'app' },
    { table: 'music_shares', namespace: 'app' },
    { table: 'music_social_profiles', namespace: 'app' },
    { table: 'music_stations', namespace: 'app' },
    { table: 'music_tracks', namespace: 'app' },
    { table: 'node_comments', namespace: 'app' },
    { table: 'node_shares', namespace: 'app' },
    { table: 'node_tags', namespace: 'app' },
    { table: 'nodes', namespace: 'app' },
    { table: 'oauth_authorization_codes', namespace: 'auth' },
    { table: 'oauth_clients', namespace: 'auth' },
    { table: 'oauth_grants', namespace: 'auth' },
    { table: 'oauth_refresh_tokens', namespace: 'auth' },
    { table: 'outbox_deliveries', namespace: 'system' },
    { table: 'outbox_events', namespace: 'system' },
    { table: 'passkey', namespace: 'auth' },
    { table: 'pdf_annotations', namespace: 'app' },
    { table: 'plugin_scope_state', namespace: 'app' },
    { table: 'presentations', namespace: 'app' },
    { table: 'search_chunks', namespace: 'system' },
    { table: 'service_keys', namespace: 'auth' },
    { table: 'session', namespace: 'auth' },
    { table: 'share_links', namespace: 'app' },
    { table: 'sheet_cells', namespace: 'app' },
    { table: 'sheet_tabs', namespace: 'app' },
    { table: 'sheet_workbooks', namespace: 'app' },
    { table: 'sheets', namespace: 'app' },
    { table: 'ssh_hosts', namespace: 'app' },
    { table: 'tags', namespace: 'app' },
    { table: 'two_factor', namespace: 'auth' },
    { table: 'user', namespace: 'auth' },
    { table: 'user_active_host', namespace: 'app' },
    { table: 'user_settings', namespace: 'app' },
    { table: 'verification', namespace: 'auth' },
    { table: 'video_bookmarks', namespace: 'app' },
    { table: 'video_library_items', namespace: 'app' },
    { table: 'video_playlist_items', namespace: 'app' },
    { table: 'video_playlists', namespace: 'app' },
    { table: 'workspace_invites', namespace: 'app' },
    { table: 'workspace_members', namespace: 'app' },
    { table: 'workspace_settings', namespace: 'app' },
    { table: 'workspaces', namespace: 'app' },
  ];

const MOVE_PAIRS = NAMESPACE_TABLES.map(
  ({ table, namespace }) => `('${table}', '${namespace}')`,
).join(', ');

export function namespaceSql(names: RlsRoleNames): string {
  return `
create schema if not exists app;
create schema if not exists auth;
create schema if not exists system;
revoke create on schema public from public;
revoke create on schema app from public;
revoke all on schema auth from public;
revoke all on schema system from public;
grant usage on schema app to public;

do $$
declare
  pair record;
begin
  for pair in select * from (values ${MOVE_PAIRS}) as v(tablename, namespace) loop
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
  if exists (select from pg_roles where rolname = '${names.migrator}') then
    execute 'alter schema app owner to "${names.migrator}"';
    execute 'alter schema auth owner to "${names.migrator}"';
    execute 'alter schema system owner to "${names.migrator}"';
    execute 'grant all on schema app, auth, system to "${names.migrator}"';
    execute 'alter role "${names.migrator}" set search_path = app, auth, system, public, pg_temp';
  end if;
  if exists (select from pg_roles where rolname = '${names.app}') then
    execute 'grant usage on schema app, auth, system to "${names.app}"';
    execute 'grant select, insert, update, delete on all tables in schema app, auth, system to "${names.app}"';
    execute 'grant usage, select on all sequences in schema app, auth, system to "${names.app}"';
    execute 'alter role "${names.app}" set search_path = app, auth, system, public, pg_temp';
  end if;
  if exists (select from pg_roles where rolname = '${names.panel}') then
    execute 'grant usage on schema app to "${names.panel}"';
    execute 'revoke all on schema auth from "${names.panel}"';
    execute 'revoke all on schema system from "${names.panel}"';
    execute 'alter role "${names.panel}" set search_path = app, public, pg_temp';
  end if;
exception when insufficient_privilege then
  raise notice 'dockflow namespaces: role grants skipped (insufficient privilege); host provisioning required (db:roles)';
end $$;
`;
}

/** Auth/system membership re-exported for the classification gate. */
export { AUTH_TABLES, SYSTEM_TABLES };
