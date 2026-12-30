-- contract: file_versions/media_derivatives node + workspace FKs
-- (renumbered 0058 -> 0072 in the tournament final, after the
-- 0064 namespaces).
-- data-migration: recovered nodes for orphan file/media rows
-- (database.md §1, PLAN row 19). Rows whose workspace is gone are
-- unreachable and purged under the append-only purge GUC; rows whose
-- node is missing but whose workspace lives gain a recovered file/
-- media node owned by the version creator (or workspace owner), so
-- no version bytes are lost to the FK flip. Then the four FKs land.
SET search_path = app, auth, system, public, pg_temp;--> statement-breakpoint
select set_config('app.append_only_purge', 'on', true);--> statement-breakpoint
delete from "file_versions" fv
where not exists (select 1 from "workspaces" w where w."id" = fv."workspace_id");--> statement-breakpoint
delete from "media_derivatives" md
where not exists (select 1 from "workspaces" w where w."id" = md."workspace_id");--> statement-breakpoint
insert into "nodes" ("id", "owner_id", "workspace_id", "parent_id", "kind", "name", "version")
select distinct on (fv."node_id")
  fv."node_id",
  coalesce(fv."created_by", w."owner_id"),
  fv."workspace_id",
  null,
  'file',
  'recovered-' || fv."node_id"::text,
  1
from "file_versions" fv
join "workspaces" w on w."id" = fv."workspace_id"
where not exists (select 1 from "nodes" n where n."id" = fv."node_id")
order by fv."node_id", fv."version_no"
on conflict ("id") do nothing;--> statement-breakpoint
insert into "nodes" ("id", "owner_id", "workspace_id", "parent_id", "kind", "name", "version")
select distinct on (md."node_id")
  md."node_id",
  w."owner_id",
  md."workspace_id",
  null,
  'media',
  'recovered-' || md."node_id"::text,
  1
from "media_derivatives" md
join "workspaces" w on w."id" = md."workspace_id"
where not exists (select 1 from "nodes" n where n."id" = md."node_id")
order by md."node_id"
on conflict ("id") do nothing;--> statement-breakpoint
ALTER TABLE "file_versions" ADD CONSTRAINT "file_versions_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "app"."nodes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file_versions" ADD CONSTRAINT "file_versions_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "app"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- media_derivatives node FK already landed in 0066; only its
-- workspace FK is new here.
ALTER TABLE "media_derivatives" ADD CONSTRAINT "media_derivatives_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "app"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
