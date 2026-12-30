-- expand: node comments + tags (database.md §1).
-- node_comments (threaded, resolvable, soft-deleted), tags
-- (workspace-scoped canonical names, one live per workspace+name)
-- and node_tags join, all FK'd to nodes.id so the single permission
-- check (packages/server/src/node-access.ts) governs them. All
-- three carry workspace_id NOT NULL from birth. RLS at the end is
-- verbatim from packages/server/src/db/node-comments-tags-rls-sql.ts,
-- which db:push also applies.
CREATE TABLE "node_comments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"node_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"author_id" text,
	"parent_comment_id" uuid,
	"body" text NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by" text,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "node_comments_body_nonempty" CHECK (length(trim("node_comments"."body")) > 0),
	CONSTRAINT "node_comments_not_own_parent" CHECK ("node_comments"."parent_comment_id" is null or "node_comments"."parent_comment_id" <> "node_comments"."id")
);
--> statement-breakpoint
CREATE TABLE "node_tags" (
	"node_id" uuid NOT NULL,
	"tag_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"added_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "node_tags_node_id_tag_id_pk" PRIMARY KEY("node_id","tag_id")
);
--> statement-breakpoint
CREATE TABLE "tags" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"color" text,
	"created_by" text,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tags_name_canonical" CHECK (length(trim("tags"."name")) > 0 and "tags"."name" = lower(trim("tags"."name"))),
	CONSTRAINT "tags_color_hex" CHECK ("tags"."color" is null or "tags"."color" ~ '^#[0-9a-fA-F]{6}$')
);
--> statement-breakpoint
ALTER TABLE "node_comments" ADD CONSTRAINT "node_comments_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "node_comments" ADD CONSTRAINT "node_comments_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "node_comments" ADD CONSTRAINT "node_comments_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "node_comments" ADD CONSTRAINT "node_comments_parent_comment_id_node_comments_id_fk" FOREIGN KEY ("parent_comment_id") REFERENCES "public"."node_comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "node_comments" ADD CONSTRAINT "node_comments_resolved_by_user_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "node_tags" ADD CONSTRAINT "node_tags_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "node_tags" ADD CONSTRAINT "node_tags_tag_id_tags_id_fk" FOREIGN KEY ("tag_id") REFERENCES "public"."tags"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "node_tags" ADD CONSTRAINT "node_tags_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "node_tags" ADD CONSTRAINT "node_tags_added_by_user_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tags" ADD CONSTRAINT "tags_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tags" ADD CONSTRAINT "tags_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "node_comments_workspace_idx" ON "node_comments" USING btree ("workspace_id","node_id");--> statement-breakpoint
CREATE INDEX "node_comments_node_created_idx" ON "node_comments" USING btree ("node_id","created_at","id") WHERE "node_comments"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "node_comments_author_idx" ON "node_comments" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "node_comments_parent_idx" ON "node_comments" USING btree ("parent_comment_id");--> statement-breakpoint
CREATE INDEX "node_comments_resolved_by_idx" ON "node_comments" USING btree ("resolved_by");--> statement-breakpoint
CREATE UNIQUE INDEX "node_comments_node_id_id_idx" ON "node_comments" USING btree ("node_id","id");--> statement-breakpoint
CREATE INDEX "node_tags_workspace_idx" ON "node_tags" USING btree ("workspace_id","tag_id");--> statement-breakpoint
CREATE INDEX "node_tags_tag_idx" ON "node_tags" USING btree ("tag_id","node_id");--> statement-breakpoint
CREATE INDEX "node_tags_added_by_idx" ON "node_tags" USING btree ("added_by");--> statement-breakpoint
CREATE INDEX "tags_workspace_idx" ON "tags" USING btree ("workspace_id","name");--> statement-breakpoint
CREATE INDEX "tags_created_by_idx" ON "tags" USING btree ("created_by");--> statement-breakpoint
CREATE UNIQUE INDEX "tags_live_workspace_name_idx" ON "tags" USING btree ("workspace_id","name") WHERE "tags"."deleted_at" is null;;--> statement-breakpoint
do $$
begin
if exists (select from pg_tables where schemaname = 'public' and tablename = 'node_comments') then
  execute 'alter table public.node_comments enable row level security';
  execute 'drop policy if exists node_comments_tenant_member_all on public.node_comments';
  execute format('create policy node_comments_tenant_member_all on public.node_comments as permissive for all to public using (%s) with check (%s)', $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
end if;
if exists (select from pg_tables where schemaname = 'public' and tablename = 'node_comments') then
  execute 'alter table public.node_comments enable row level security';
  execute 'drop policy if exists node_comments_author_select on public.node_comments';
  execute format('create policy node_comments_author_select on public.node_comments as permissive for select to public using (%s)', $expr$author_id = nullif(current_setting('app.user_id', true), '')$expr$);
end if;
if exists (select from pg_tables where schemaname = 'public' and tablename = 'node_comments') then
  execute 'alter table public.node_comments enable row level security';
  execute 'drop policy if exists node_comments_author_update on public.node_comments';
  execute format('create policy node_comments_author_update on public.node_comments as permissive for update to public using (%s) with check (%s)', $expr$author_id = nullif(current_setting('app.user_id', true), '')$expr$, $expr$author_id = nullif(current_setting('app.user_id', true), '')$expr$);
end if;
if exists (select from pg_tables where schemaname = 'public' and tablename = 'node_comments') then
  execute 'alter table public.node_comments enable row level security';
  execute 'drop policy if exists node_comments_share_subject_select on public.node_comments';
  execute format('create policy node_comments_share_subject_select on public.node_comments as permissive for select to public using (%s)', $expr$exists (select from node_shares s where s.node_id = node_id and s.revoked_at is null and (s.expires_at is null or s.expires_at > now()) and (s.subject_user_id = nullif(current_setting('app.user_id', true), '') or dockflow_private.has_workspace_role(s.subject_workspace_id, nullif(current_setting('app.user_id', true), ''), null)))$expr$);
end if;
if exists (select from pg_tables where schemaname = 'public' and tablename = 'node_comments') then
  execute 'alter table public.node_comments enable row level security';
  execute 'drop policy if exists node_comments_share_subject_insert on public.node_comments';
  execute format('create policy node_comments_share_subject_insert on public.node_comments as permissive for insert to public with check (%s)', $expr$author_id = nullif(current_setting('app.user_id', true), '') and exists (select from node_shares s where s.node_id = node_id and s.revoked_at is null and (s.expires_at is null or s.expires_at > now()) and (s.subject_user_id = nullif(current_setting('app.user_id', true), '') or dockflow_private.has_workspace_role(s.subject_workspace_id, nullif(current_setting('app.user_id', true), ''), null)) and s.role in ('commenter', 'editor', 'owner'))$expr$);
end if;
if exists (select from pg_tables where schemaname = 'public' and tablename = 'tags') then
  execute 'alter table public.tags enable row level security';
  execute 'drop policy if exists tags_tenant_member_all on public.tags';
  execute format('create policy tags_tenant_member_all on public.tags as permissive for all to public using (%s) with check (%s)', $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
end if;
if exists (select from pg_tables where schemaname = 'public' and tablename = 'node_tags') then
  execute 'alter table public.node_tags enable row level security';
  execute 'drop policy if exists node_tags_tenant_member_all on public.node_tags';
  execute format('create policy node_tags_tenant_member_all on public.node_tags as permissive for all to public using (%s) with check (%s)', $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
end if;
if exists (select from pg_tables where schemaname = 'public' and tablename = 'node_tags') then
  execute 'alter table public.node_tags enable row level security';
  execute 'drop policy if exists node_tags_share_subject_select on public.node_tags';
  execute format('create policy node_tags_share_subject_select on public.node_tags as permissive for select to public using (%s)', $expr$exists (select from node_shares s where s.node_id = node_id and s.revoked_at is null and (s.expires_at is null or s.expires_at > now()) and (s.subject_user_id = nullif(current_setting('app.user_id', true), '') or dockflow_private.has_workspace_role(s.subject_workspace_id, nullif(current_setting('app.user_id', true), ''), null)))$expr$);
end if;
end $$;
--> statement-breakpoint
-- updated_at triggers (database.md §13) for the 0052/0057 tables:
DROP TRIGGER IF EXISTS conversation_participants_set_updated_at ON "conversation_participants";
CREATE TRIGGER conversation_participants_set_updated_at BEFORE UPDATE ON "conversation_participants" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();--> statement-breakpoint
DROP TRIGGER IF EXISTS node_shares_set_updated_at ON "node_shares";
CREATE TRIGGER node_shares_set_updated_at BEFORE UPDATE ON "node_shares" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();--> statement-breakpoint
DROP TRIGGER IF EXISTS share_links_set_updated_at ON "share_links";
CREATE TRIGGER share_links_set_updated_at BEFORE UPDATE ON "share_links" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();--> statement-breakpoint
DROP TRIGGER IF EXISTS node_comments_set_updated_at ON "node_comments";
CREATE TRIGGER node_comments_set_updated_at BEFORE UPDATE ON "node_comments" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();--> statement-breakpoint
DROP TRIGGER IF EXISTS tags_set_updated_at ON "tags";
CREATE TRIGGER tags_set_updated_at BEFORE UPDATE ON "tags" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();--> statement-breakpoint
-- Canonical RLS enforcement refresh (internal-table revoke list
-- gains node_comments/tags/node_tags):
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
       where schemaname = 'public' and tablename = any (array['account', 'audit_events', 'blender_scenes', 'browser_bookmarks', 'browser_downloads', 'browser_history', 'browser_sessions', 'cad_designs', 'chat_messages', 'clipboard_items', 'conversation_participants', 'conversations', 'db_connections', 'db_export_schedules', 'diagrams', 'doc_snapshots', 'doc_updates', 'doc_versions', 'document_states', 'github_connections', 'jobs', 'keychain_items', 'keychain_vaults', 'layouts', 'music_acquisitions', 'music_history', 'music_playlists', 'music_podcast_bookmarks', 'music_podcast_episodes', 'music_podcasts', 'music_queue', 'music_stations', 'music_tracks', 'node_comments', 'node_shares', 'node_tags', 'outbox_deliveries', 'outbox_events', 'pdf_annotations', 'presentations', 'session', 'share_links', 'sheet_workbooks', 'ssh_hosts', 'tags', 'user', 'user_active_host', 'user_settings', 'verification', 'video_bookmarks', 'video_library_items', 'video_playlists'])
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
