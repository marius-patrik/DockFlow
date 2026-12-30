-- Settings/layouts named rows (database.md §1, PLAN rows 20+21):
-- user_settings per-key rows + workspace_settings defaults, layouts
-- named rows (existing blob becomes the Default layout). Transform
-- verbatim from packages/server/src/db/settings-layouts-rows-sql.ts,
-- which db:push also runs pre-push on the old blob shape. Row 21
-- node_shares/share_links already landed in 0052 (verified, no
-- duplicate here). Runs after the 0064 namespace move, so the blob
-- tables live in app and FKs name auth/app; the namespace registry
-- gain (workspace_settings) and the RLS enforcement refresh ride
-- verbatim at the end.
-- data-migration: settings blob explodes to per-key rows with a
-- sentinel version row; layouts blob becomes the Default named row.
-- contract: blob columns drop in the same change that ships the
-- per-key/named-row readers and writers; the API object shape is
-- unchanged, and db:push runs this transform before the new server
-- serves, so no running version reads the old shape after it.
SET search_path = app, auth, system, public, pg_temp;--> statement-breakpoint
-- contract: blob columns drop in the same change that ships the
-- per-key/named-row readers and writers; the API object shape is
-- unchanged, and db:push runs this transform before the new server
-- serves, so no running version reads the old shape after it.
CREATE TABLE "user_settings_rows" (
	"user_id" text NOT NULL,
	"key" text NOT NULL,
	"value" jsonb NOT NULL,
	"schema_version" integer DEFAULT 1 NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_settings_rows_user_id_key_pk" PRIMARY KEY("user_id","key"),
	CONSTRAINT "user_settings_key_length" CHECK (length("key") <= 512),
	CONSTRAINT "user_settings_schema_version_positive" CHECK ("schema_version" >= 1),
	CONSTRAINT "user_settings_version_positive" CHECK ("version" >= 1),
	CONSTRAINT "user_settings_value_size_cap" CHECK ("value" is null or pg_column_size("value") <= 1048576)
);
--> statement-breakpoint
INSERT INTO "user_settings_rows" ("user_id", "key", "value", "schema_version", "version", "updated_at")
SELECT s."user_id", entry."key", entry."value", s."schema_version", s."version", s."updated_at"
FROM "user_settings" s, jsonb_each(s."data") AS entry
WHERE jsonb_typeof(s."data") = 'object' AND entry."key" <> '__dockflow.settingsVersion';
--> statement-breakpoint
INSERT INTO "user_settings_rows" ("user_id", "key", "value", "schema_version", "version", "updated_at")
SELECT "user_id", '__dockflow.settingsVersion', to_jsonb("version"), "schema_version", "version", "updated_at"
FROM "user_settings";
--> statement-breakpoint
DROP TABLE "user_settings";
--> statement-breakpoint
ALTER TABLE "user_settings_rows" RENAME TO "user_settings";
--> statement-breakpoint
ALTER TABLE "user_settings" RENAME CONSTRAINT "user_settings_rows_user_id_key_pk" TO "user_settings_user_id_key_pk";
--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE TABLE "workspace_settings" (
	"workspace_id" uuid NOT NULL,
	"key" text NOT NULL,
	"value" jsonb NOT NULL,
	"schema_version" integer DEFAULT 1 NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspace_settings_workspace_id_key_pk" PRIMARY KEY("workspace_id","key"),
	CONSTRAINT "workspace_settings_key_length" CHECK (length("key") <= 512),
	CONSTRAINT "workspace_settings_schema_version_positive" CHECK ("schema_version" >= 1),
	CONSTRAINT "workspace_settings_version_positive" CHECK ("version" >= 1),
	CONSTRAINT "workspace_settings_value_size_cap" CHECK ("value" is null or pg_column_size("value") <= 1048576)
);
--> statement-breakpoint
ALTER TABLE "workspace_settings" ADD CONSTRAINT "workspace_settings_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "app"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "workspace_settings" ADD CONSTRAINT "workspace_settings_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "auth"."user"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "workspace_settings_updated_by_idx" ON "workspace_settings" USING btree ("updated_by");
--> statement-breakpoint
ALTER TABLE "layouts" ADD COLUMN "id" uuid;
--> statement-breakpoint
ALTER TABLE "layouts" ADD COLUMN "name" text;
--> statement-breakpoint
ALTER TABLE "layouts" ADD COLUMN "state" jsonb;
--> statement-breakpoint
ALTER TABLE "layouts" ADD COLUMN "created_at" timestamp with time zone;
--> statement-breakpoint
UPDATE "layouts" SET
	"id" = (
		substr(hex, 1, 8) || '-' || substr(hex, 9, 4) || '-7' || substr(hex, 14, 3)
		|| '-' || substr('89ab', 1 + floor(random() * 4)::int, 1) || substr(hex, 18, 3)
		|| '-' || substr(hex, 21, 12)
	)::uuid,
	"name" = 'Default',
	"state" = "data",
	"created_at" = "updated_at"
FROM (
	SELECT "user_id",
		lpad(to_hex((extract(epoch from "updated_at") * 1000)::bigint), 12, '0')
			|| substr(replace(gen_random_uuid()::text, '-', ''), 13, 20) AS hex
	FROM "layouts"
) AS backfill
WHERE "layouts"."user_id" = backfill."user_id";
--> statement-breakpoint
ALTER TABLE "layouts" ALTER COLUMN "id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "layouts" ALTER COLUMN "name" SET DEFAULT 'Default';
--> statement-breakpoint
ALTER TABLE "layouts" ALTER COLUMN "name" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "layouts" ALTER COLUMN "state" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "layouts" ALTER COLUMN "created_at" SET DEFAULT now();
--> statement-breakpoint
ALTER TABLE "layouts" ALTER COLUMN "created_at" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "layouts" DROP CONSTRAINT "layouts_pkey";
--> statement-breakpoint
ALTER TABLE "layouts" ADD CONSTRAINT "layouts_pkey" PRIMARY KEY ("id");
--> statement-breakpoint
ALTER TABLE "layouts" DROP CONSTRAINT IF EXISTS "layouts_data_size_cap";
--> statement-breakpoint
ALTER TABLE "layouts" DROP COLUMN "data";
--> statement-breakpoint
ALTER TABLE "layouts" ADD CONSTRAINT "layouts_name_nonempty" CHECK (length(btrim("name")) > 0 and length("name") <= 120 and "name" = btrim("name"));
--> statement-breakpoint
ALTER TABLE "layouts" ADD CONSTRAINT "layouts_state_size_cap" CHECK ("state" is null or pg_column_size("state") <= 4194304);
--> statement-breakpoint
CREATE UNIQUE INDEX "layouts_user_name_lower_idx" ON "layouts" USING btree ("user_id", lower("name"));
--> statement-breakpoint
do $$
begin
if exists (select from pg_tables where schemaname = 'app' and tablename = 'workspace_settings') then
  execute 'alter table app.workspace_settings enable row level security';
  execute 'drop policy if exists workspace_settings_member_select on app.workspace_settings';
  execute format('create policy workspace_settings_member_select on app.workspace_settings as permissive for select to public using (%s)', $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
  execute 'drop policy if exists workspace_settings_admin_all on app.workspace_settings';
  execute format('create policy workspace_settings_admin_all on app.workspace_settings as permissive for all to public using (%s) with check (%s)', $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), array['owner', 'admin']) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), array['owner', 'admin']) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
end if;
end $$;
--> statement-breakpoint
-- Namespace registry refresh (workspace_settings joins app):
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
  for pair in select * from (values ('account', 'auth'), ('audit_events', 'system'), ('blender_scenes', 'app'), ('blobs', 'app'), ('browser_bookmarks', 'app'), ('browser_downloads', 'app'), ('browser_history', 'app'), ('browser_sessions', 'app'), ('cad_designs', 'app'), ('chat_messages', 'app'), ('clipboard_items', 'app'), ('conversation_participants', 'app'), ('conversations', 'app'), ('db_connections', 'app'), ('db_export_schedules', 'app'), ('diagrams', 'app'), ('doc_snapshots', 'app'), ('doc_updates', 'app'), ('doc_versions', 'app'), ('document_states', 'app'), ('file_versions', 'app'), ('github_connections', 'auth'), ('host_capability_grants', 'app'), ('idempotency_keys', 'system'), ('illustrator_documents', 'app'), ('jobs', 'system'), ('keychain_items', 'app'), ('keychain_shares', 'app'), ('keychain_vaults', 'app'), ('layouts', 'app'), ('mcp_tokens', 'system'), ('media_assets', 'app'), ('media_derivatives', 'app'), ('music_acquisitions', 'app'), ('music_blocks', 'app'), ('music_follows', 'app'), ('music_history', 'app'), ('music_playlist_items', 'app'), ('music_playlists', 'app'), ('music_podcast_bookmarks', 'app'), ('music_podcast_episodes', 'app'), ('music_podcasts', 'app'), ('music_queue', 'app'), ('music_reports', 'app'), ('music_share_comments', 'app'), ('music_share_likes', 'app'), ('music_shares', 'app'), ('music_social_profiles', 'app'), ('music_stations', 'app'), ('music_tracks', 'app'), ('node_comments', 'app'), ('node_shares', 'app'), ('node_tags', 'app'), ('nodes', 'app'), ('oauth_authorization_codes', 'auth'), ('oauth_clients', 'auth'), ('oauth_grants', 'auth'), ('oauth_refresh_tokens', 'auth'), ('outbox_deliveries', 'system'), ('outbox_events', 'system'), ('passkey', 'auth'), ('pdf_annotations', 'app'), ('plugin_scope_state', 'app'), ('presentations', 'app'), ('search_chunks', 'system'), ('service_keys', 'auth'), ('session', 'auth'), ('share_links', 'app'), ('sheet_workbooks', 'app'), ('ssh_hosts', 'app'), ('tags', 'app'), ('two_factor', 'auth'), ('user', 'auth'), ('user_active_host', 'app'), ('user_settings', 'app'), ('verification', 'auth'), ('video_bookmarks', 'app'), ('video_library_items', 'app'), ('video_playlist_items', 'app'), ('video_playlists', 'app'), ('workspace_invites', 'app'), ('workspace_members', 'app'), ('workspace_settings', 'app'), ('workspaces', 'app')) as v(tablename, namespace) loop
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
-- Canonical RLS enforcement refresh (internal-table revoke list
-- gains workspace_settings):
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
    grant usage on schema app, auth, system to "dockflow_app";
    grant select, insert, update, delete on all tables in schema app, auth, system to "dockflow_app";
    grant usage, select, update on all sequences in schema app, auth, system to "dockflow_app";
    grant execute on all functions in schema app, auth, system to "dockflow_app";
    if exists (select 1 from pg_namespace where nspname = 'dockflow_private') then
      grant usage on schema dockflow_private to "dockflow_app";
      grant execute on all functions in schema dockflow_private to "dockflow_app";
    end if;
  end if;
  if exists (select from pg_roles where rolname = 'dockflow_migrator') then
    execute format('grant connect, create on database %I to "dockflow_migrator"', current_database());
    grant usage, create on schema app, auth, system to "dockflow_migrator";
  end if;
  if exists (select from pg_roles where rolname = 'dockflow_panel') then
    execute format('grant connect on database %I to "dockflow_panel"', current_database());
    grant usage on schema app to "dockflow_panel";
    grant select, insert, update, delete on all tables in schema app to "dockflow_panel";
    grant usage, select, update on all sequences in schema app to "dockflow_panel";
  end if;
exception when insufficient_privilege then
  raise notice 'dockflow rls: grants skipped (insufficient privilege); host provisioning required (db:roles)';
end $$;

do $$
begin
  revoke all on all tables in schema public from public;
  revoke all on all tables in schema app from public;
  revoke all on all tables in schema auth from public;
  revoke all on all tables in schema system from public;
  revoke create on schema public from public;
  revoke create on schema app from public;
  revoke all on schema auth from public;
  revoke all on schema system from public;
exception when insufficient_privilege then
  raise notice 'dockflow rls: public grant revoke skipped (insufficient privilege)';
end $$;

do $$
declare
  t record;
begin
  if exists (select from pg_roles where rolname = 'dockflow_panel') then
    for t in
      select schemaname, tablename from pg_tables
       where schemaname in ('app', 'auth', 'system') and tablename = any (array['account', 'audit_events', 'blender_scenes', 'browser_bookmarks', 'browser_downloads', 'browser_history', 'browser_sessions', 'cad_designs', 'chat_messages', 'clipboard_items', 'conversation_participants', 'conversations', 'db_connections', 'db_export_schedules', 'diagrams', 'doc_snapshots', 'doc_updates', 'doc_versions', 'document_states', 'github_connections', 'jobs', 'keychain_items', 'keychain_vaults', 'layouts', 'media_assets', 'media_derivatives', 'music_acquisitions', 'music_history', 'music_playlists', 'music_podcast_bookmarks', 'music_podcast_episodes', 'music_podcasts', 'music_queue', 'music_stations', 'music_tracks', 'node_comments', 'node_shares', 'node_tags', 'outbox_deliveries', 'outbox_events', 'pdf_annotations', 'presentations', 'session', 'share_links', 'sheet_workbooks', 'ssh_hosts', 'tags', 'user', 'user_active_host', 'user_settings', 'verification', 'video_bookmarks', 'video_library_items', 'video_playlists', 'workspace_settings'])
    loop
      execute format('revoke all on table %I.%I from "dockflow_panel"', t.schemaname, t.tablename);
    end loop;
  end if;
exception when insufficient_privilege then
  raise notice 'dockflow rls: panel internal-table revoke skipped (insufficient privilege)';
end $$;

do $$
declare
  creator text;
  ns text;
begin
  foreach creator in array array[current_user, 'dockflow_migrator', 'dockflow_panel'] loop
    if exists (select from pg_roles where rolname = creator)
       and (creator = current_user
            or exists (select from pg_roles where rolname = current_user and rolsuper)
            or case when exists (select from pg_roles where rolname = creator)
                    then pg_has_role(current_user, creator, 'member') else false end) then
      if exists (select from pg_roles where rolname = 'dockflow_app') then
        foreach ns in array array['app', 'auth', 'system'] loop
          execute format(
            'alter default privileges for role %I in schema %I grant select, insert, update, delete on tables to "dockflow_app"',
            creator, ns);
          execute format(
            'alter default privileges for role %I in schema %I grant usage, select, update on sequences to "dockflow_app"',
            creator, ns);
          execute format(
            'alter default privileges for role %I in schema %I grant execute on functions to "dockflow_app"',
            creator, ns);
        end loop;
      end if;
      if exists (select from pg_roles where rolname = 'dockflow_panel') then
        execute format(
          'alter default privileges for role %I in schema app grant select, insert, update, delete on tables to "dockflow_panel"',
          creator);
        execute format(
          'alter default privileges for role %I in schema app grant usage, select, update on sequences to "dockflow_panel"',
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
  if exists (select from pg_tables where schemaname = 'app' and tablename = 'workspaces')
     and exists (select from pg_tables where schemaname = 'app' and tablename = 'workspace_members')
     and exists (select from pg_tables where schemaname = 'app' and tablename = 'workspace_invites') then
    drop policy if exists workspaces_owner_all on app.workspaces;
    create policy workspaces_owner_all on app.workspaces as permissive for all to public
      using (owner_id = nullif(current_setting('app.user_id', true), ''))
      with check (owner_id = nullif(current_setting('app.user_id', true), ''));
    drop policy if exists workspaces_owner_transfer on app.workspaces;
    create policy workspaces_owner_transfer on app.workspaces as permissive for update to public
      using (owner_id = nullif(current_setting('app.user_id', true), ''))
      with check (dockflow_private.has_workspace_role(id, owner_id, array['owner']));
    drop policy if exists workspaces_member_select on app.workspaces;
    create policy workspaces_member_select on app.workspaces as permissive for select to public
      using (dockflow_private.has_workspace_role(id, nullif(current_setting('app.user_id', true), ''), null));
    drop policy if exists workspace_members_self_select on app.workspace_members;
    create policy workspace_members_self_select on app.workspace_members as permissive for select to public
      using (user_id = nullif(current_setting('app.user_id', true), ''));
    drop policy if exists workspace_members_admin_all on app.workspace_members;
    create policy workspace_members_admin_all on app.workspace_members as permissive for all to public
      using (dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), array['owner', 'admin']))
      with check (dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), array['owner', 'admin']));
    drop policy if exists workspace_members_self_insert on app.workspace_members;
    create policy workspace_members_self_insert on app.workspace_members as permissive for insert to public
      with check (user_id = nullif(current_setting('app.user_id', true), '') and (
        exists (select 1 from app.workspaces w
                 where w.id = workspace_id and w.owner_id = nullif(current_setting('app.user_id', true), ''))
        or exists (select 1 from app.workspace_invites i
                    where i.workspace_id = workspace_members.workspace_id
                      and i.accepted_by = nullif(current_setting('app.user_id', true), '')
                      and i.accepted_at is not null)
      ));
    drop policy if exists workspace_invites_admin_all on app.workspace_invites;
    create policy workspace_invites_admin_all on app.workspace_invites as permissive for all to public
      using (dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), array['owner', 'admin']))
      with check (dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), array['owner', 'admin']));
    drop policy if exists workspace_invites_token_select on app.workspace_invites;
    create policy workspace_invites_token_select on app.workspace_invites as permissive for select to public
      using (token_hash = nullif(current_setting('app.invite_token_hash', true), ''));
    drop policy if exists workspace_invites_token_claim on app.workspace_invites;
    create policy workspace_invites_token_claim on app.workspace_invites as permissive for update to public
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
      if exists (select from pg_tables where schemaname = 'app' and tablename = t) then
        execute format('alter table app.%I enable row level security', t);
        execute format('alter table app.%I force row level security', t);
      end if;
    end loop;
  else
    raise notice 'dockflow rls: FORCE skipped until the membership helper is owned by a BYPASSRLS role (db:roles transfers ownership to the migrator)';
  end if;
exception when insufficient_privilege then
  raise notice 'dockflow rls: FORCE skipped (insufficient privilege); host provisioning required (db:roles)';
end $$;
--> statement-breakpoint
-- updated_at triggers (database.md §13) for the rebuilt/new tables;
-- db:push converges the same registry (updated-at-trigger-sql.ts).
DROP TRIGGER IF EXISTS user_settings_set_updated_at ON "user_settings";
--> statement-breakpoint
CREATE TRIGGER user_settings_set_updated_at BEFORE UPDATE ON "user_settings" FOR EACH ROW EXECUTE FUNCTION public.dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS workspace_settings_set_updated_at ON "workspace_settings";
--> statement-breakpoint
CREATE TRIGGER workspace_settings_set_updated_at BEFORE UPDATE ON "workspace_settings" FOR EACH ROW EXECUTE FUNCTION public.dockflow_set_updated_at();
