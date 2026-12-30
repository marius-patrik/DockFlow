-- expand: CAD/git metadata tables (database.md §1, PLAN row 17;
-- renumbered 0057 -> 0071 in the tournament final, after the
-- 0064 namespaces, so tables land in `app`).
-- cad_projects is the CAD subtype keyed by node_id with metadata
-- extracted on save; git_repos/git_refs mirror repo metadata (objects
-- stay in real git), populated by the repo scan. All carry
-- workspace_id NOT NULL from birth (git_refs through its repo).
-- RLS at the end is verbatim from
-- packages/server/src/db/metadata-rls-sql.ts, which db:push also
-- applies; updated_at triggers match the registry in
-- packages/server/src/db/updated-at-trigger-sql.ts.
SET search_path = app, auth, system, public, pg_temp;--> statement-breakpoint
CREATE TABLE "cad_projects" (
	"node_id" uuid PRIMARY KEY NOT NULL,
	"cad_design_id" integer NOT NULL,
	"workspace_id" uuid NOT NULL,
	"units" text DEFAULT 'mm' NOT NULL,
	"scene_version" integer DEFAULT 1 NOT NULL,
	"feature_count" integer DEFAULT 0 NOT NULL,
	"project" text DEFAULT '' NOT NULL,
	"folder" text DEFAULT '' NOT NULL,
	"bbox_min_x" double precision,
	"bbox_min_y" double precision,
	"bbox_min_z" double precision,
	"bbox_max_x" double precision,
	"bbox_max_y" double precision,
	"bbox_max_z" double precision,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cad_projects_units" CHECK ("cad_projects"."units" in ('mm', 'cm', 'm', 'in', 'ft')),
	CONSTRAINT "cad_projects_scene_version_positive" CHECK ("cad_projects"."scene_version" >= 1),
	CONSTRAINT "cad_projects_feature_count_nonnegative" CHECK ("cad_projects"."feature_count" >= 0),
	CONSTRAINT "cad_projects_bbox_complete" CHECK (num_nonnulls("cad_projects"."bbox_min_x", "cad_projects"."bbox_min_y", "cad_projects"."bbox_min_z", "cad_projects"."bbox_max_x", "cad_projects"."bbox_max_y", "cad_projects"."bbox_max_z") in (0, 6)),
	CONSTRAINT "cad_projects_bbox_ordered" CHECK ("cad_projects"."bbox_min_x" is null or ("cad_projects"."bbox_min_x" <= "cad_projects"."bbox_max_x" and "cad_projects"."bbox_min_y" <= "cad_projects"."bbox_max_y" and "cad_projects"."bbox_min_z" <= "cad_projects"."bbox_max_z"))
);
--> statement-breakpoint
CREATE TABLE "git_repos" (
	"node_id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"owner_id" text NOT NULL,
	"repo_id" text NOT NULL,
	"storage_path" text NOT NULL,
	"default_branch" text,
	"head_oid" text,
	"github_full_name" text,
	"last_scanned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "git_repos_repo_id_nonempty" CHECK (length(btrim("git_repos"."repo_id")) > 0),
	CONSTRAINT "git_repos_storage_path_nonempty" CHECK (length(btrim("git_repos"."storage_path")) > 0),
	CONSTRAINT "git_repos_head_oid_hex" CHECK ("git_repos"."head_oid" is null or "git_repos"."head_oid" ~ '^[0-9a-f]{40}([0-9a-f]{24})?$')
);
--> statement-breakpoint
CREATE TABLE "git_refs" (
	"repo_node_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"oid" text NOT NULL,
	"kind" text DEFAULT 'other' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "git_refs_repo_node_id_name_pk" PRIMARY KEY("repo_node_id","name"),
	CONSTRAINT "git_refs_name_nonempty" CHECK (length(btrim("git_refs"."name")) > 0),
	CONSTRAINT "git_refs_oid_hex" CHECK ("git_refs"."oid" ~ '^[0-9a-f]{40}([0-9a-f]{24})?$'),
	CONSTRAINT "git_refs_kind" CHECK ("git_refs"."kind" in ('branch', 'tag', 'remote', 'other'))
);
--> statement-breakpoint
ALTER TABLE "cad_projects" ADD CONSTRAINT "cad_projects_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "app"."nodes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cad_projects" ADD CONSTRAINT "cad_projects_cad_design_id_cad_designs_id_fk" FOREIGN KEY ("cad_design_id") REFERENCES "app"."cad_designs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cad_projects" ADD CONSTRAINT "cad_projects_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "app"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "git_repos" ADD CONSTRAINT "git_repos_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "app"."nodes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "git_repos" ADD CONSTRAINT "git_repos_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "app"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "git_repos" ADD CONSTRAINT "git_repos_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "git_refs" ADD CONSTRAINT "git_refs_repo_node_id_git_repos_node_id_fk" FOREIGN KEY ("repo_node_id") REFERENCES "app"."git_repos"("node_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "git_refs" ADD CONSTRAINT "git_refs_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "app"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cad_projects_cad_design_idx" ON "cad_projects" USING btree ("cad_design_id");--> statement-breakpoint
CREATE INDEX "cad_projects_workspace_idx" ON "cad_projects" USING btree ("workspace_id","project");--> statement-breakpoint
CREATE INDEX "cad_projects_workspace_units_idx" ON "cad_projects" USING btree ("workspace_id","units");--> statement-breakpoint
CREATE UNIQUE INDEX "git_repos_owner_repo_idx" ON "git_repos" USING btree ("owner_id","repo_id");--> statement-breakpoint
CREATE INDEX "git_repos_workspace_idx" ON "git_repos" USING btree ("workspace_id","repo_id");--> statement-breakpoint
CREATE INDEX "git_repos_github_full_name_idx" ON "git_repos" USING btree ("github_full_name");--> statement-breakpoint
CREATE INDEX "git_refs_workspace_idx" ON "git_refs" USING btree ("workspace_id","repo_node_id");--> statement-breakpoint
CREATE INDEX "git_refs_oid_idx" ON "git_refs" USING btree ("oid");--> statement-breakpoint
CREATE INDEX "git_refs_name_idx" ON "git_refs" USING btree ("name");--> statement-breakpoint
do $$
begin
if exists (select from pg_tables where schemaname = 'app' and tablename = 'cad_projects') then
  execute 'alter table app.cad_projects enable row level security';
  execute 'drop policy if exists cad_projects_tenant_member_all on app.cad_projects';
  execute format('create policy cad_projects_tenant_member_all on app.cad_projects as permissive for all to public using (%s) with check (%s)', $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
end if;
if exists (select from pg_tables where schemaname = 'app' and tablename = 'git_repos') then
  execute 'alter table app.git_repos enable row level security';
  execute 'drop policy if exists git_repos_tenant_member_all on app.git_repos';
  execute format('create policy git_repos_tenant_member_all on app.git_repos as permissive for all to public using (%s) with check (%s)', $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
end if;
if exists (select from pg_tables where schemaname = 'app' and tablename = 'git_refs') then
  execute 'alter table app.git_refs enable row level security';
  execute 'drop policy if exists git_refs_tenant_member_all on app.git_refs';
  execute format('create policy git_refs_tenant_member_all on app.git_refs as permissive for all to public using (%s) with check (%s)', $expr$exists (select 1 from app.git_repos r where r.node_id = repo_node_id and dockflow_private.has_workspace_role(r.workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or r.workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid)))$expr$, $expr$exists (select 1 from app.git_repos r where r.node_id = repo_node_id and dockflow_private.has_workspace_role(r.workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or r.workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid)))$expr$);
end if;
end $$;;--> statement-breakpoint
DROP TRIGGER IF EXISTS cad_projects_set_updated_at ON "cad_projects";
CREATE TRIGGER cad_projects_set_updated_at BEFORE UPDATE ON "cad_projects" FOR EACH ROW EXECUTE FUNCTION public.dockflow_set_updated_at();--> statement-breakpoint
DROP TRIGGER IF EXISTS git_refs_set_updated_at ON "git_refs";
CREATE TRIGGER git_refs_set_updated_at BEFORE UPDATE ON "git_refs" FOR EACH ROW EXECUTE FUNCTION public.dockflow_set_updated_at();--> statement-breakpoint
DROP TRIGGER IF EXISTS git_repos_set_updated_at ON "git_repos";
CREATE TRIGGER git_repos_set_updated_at BEFORE UPDATE ON "git_repos" FOR EACH ROW EXECUTE FUNCTION public.dockflow_set_updated_at();--> statement-breakpoint
