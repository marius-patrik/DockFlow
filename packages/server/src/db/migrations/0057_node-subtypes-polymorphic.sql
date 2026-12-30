-- Node subtypes + polymorphic-reference removal (database.md §1,
-- PLAN rows 12-13): documents/sheets 1:1 subtype tables keyed by
-- node_id PK/FK CASCADE with plaintext/word-count and
-- tabs/sparse-cells projections; node_comments/node_tags satellites
-- FK to nodes.id; document_states/sheet_workbooks/pdf_annotations
-- gain node_id FKs; file_versions/media_derivatives node/workspace
-- become real FKs; search_chunks drops the polymorphic
-- (entity_type, entity_id) key for node_id NOT NULL FK.
-- data-migration: subtype/comment/pdf-node backfills below derive
-- every row from existing editor state (deterministic node ids
-- matching nodes-backfill.ts); rows whose node identity does not
-- exist yet are completed by the maintenance reconciler, which
-- allocates sibling names under lock. Search chunks without a
-- node are a rebuildable projection and are dropped; orphan
-- file_versions/media_derivatives (node/workspace already gone,
-- unreachable through any read path) are deleted before the FKs.
-- contract: search_chunks entity columns drop and node_id /
-- pdf_annotations node+workspace SET NOT NULL break the previous
-- app version's search/pdf writers; schema and app deploy together
-- on the serving host (db:push/migrate in the same update), and
-- the search projection is rebuildable from node saves.;
--> statement-breakpoint
CREATE TABLE "documents" (
	"node_id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"document_state_id" integer NOT NULL,
	"mode" text DEFAULT 'wysiwyg' NOT NULL,
	"plaintext" text DEFAULT '' NOT NULL,
	"word_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "documents_mode" CHECK ("documents"."mode" in ('wysiwyg', 'typst', 'latex', 'markdown', 'pdf')),
	CONSTRAINT "documents_word_count_nonnegative" CHECK ("documents"."word_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "node_comments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"node_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"author_id" text,
	"author_name" text DEFAULT '' NOT NULL,
	"body" text NOT NULL,
	"quote" text DEFAULT '' NOT NULL,
	"source" text DEFAULT 'node' NOT NULL,
	"source_key" text,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "node_comments_body_nonempty" CHECK (length(trim("node_comments"."body")) > 0),
	CONSTRAINT "node_comments_source" CHECK ("node_comments"."source" in ('node', 'document', 'sheet'))
);
--> statement-breakpoint
CREATE TABLE "node_tag_assignments" (
	"node_id" uuid NOT NULL,
	"tag_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "node_tag_assignments_node_id_tag_id_pk" PRIMARY KEY("node_id","tag_id")
);
--> statement-breakpoint
CREATE TABLE "node_tags" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "node_tags_name_nonempty" CHECK (length(trim("node_tags"."name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "sheet_cells" (
	"tab_id" uuid NOT NULL,
	"sheet_node_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"row_key" integer NOT NULL,
	"col_key" integer NOT NULL,
	"input" text,
	"value_text" text,
	"value_number" double precision,
	"value_boolean" boolean,
	"format" jsonb,
	"schema_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sheet_cells_tab_id_row_key_col_key_pk" PRIMARY KEY("tab_id","row_key","col_key"),
	CONSTRAINT "sheet_cells_row_key_nonnegative" CHECK ("sheet_cells"."row_key" >= 0),
	CONSTRAINT "sheet_cells_col_key_nonnegative" CHECK ("sheet_cells"."col_key" >= 0),
	CONSTRAINT "sheet_cells_one_typed_value" CHECK (num_nonnulls("sheet_cells"."value_text", "sheet_cells"."value_number", "sheet_cells"."value_boolean") <= 1),
	CONSTRAINT "sheet_cells_schema_version_positive" CHECK ("sheet_cells"."schema_version" >= 1),
	CONSTRAINT "sheet_cells_format_size_cap" CHECK ("sheet_cells"."format" is null or pg_column_size("sheet_cells"."format") <= 262144)
);
--> statement-breakpoint
CREATE TABLE "sheet_tabs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"sheet_node_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"tab_key" text NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"row_count" integer DEFAULT 1000 NOT NULL,
	"column_count" integer DEFAULT 26 NOT NULL,
	"is_hidden" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sheet_tabs_position_nonnegative" CHECK ("sheet_tabs"."position" >= 0),
	CONSTRAINT "sheet_tabs_row_count_positive" CHECK ("sheet_tabs"."row_count" >= 1),
	CONSTRAINT "sheet_tabs_column_count_positive" CHECK ("sheet_tabs"."column_count" >= 1),
	CONSTRAINT "sheet_tabs_tab_key_nonempty" CHECK (length(trim("sheet_tabs"."tab_key")) > 0)
);
--> statement-breakpoint
CREATE TABLE "sheets" (
	"node_id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"sheet_workbook_id" integer NOT NULL,
	"tab_count" integer DEFAULT 0 NOT NULL,
	"cell_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sheets_tab_count_nonnegative" CHECK ("sheets"."tab_count" >= 0),
	CONSTRAINT "sheets_cell_count_nonnegative" CHECK ("sheets"."cell_count" >= 0)
);
--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_document_state_id_document_states_id_fk" FOREIGN KEY ("document_state_id") REFERENCES "public"."document_states"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "node_comments" ADD CONSTRAINT "node_comments_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "node_comments" ADD CONSTRAINT "node_comments_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "node_comments" ADD CONSTRAINT "node_comments_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "node_tag_assignments" ADD CONSTRAINT "node_tag_assignments_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "node_tag_assignments" ADD CONSTRAINT "node_tag_assignments_tag_id_node_tags_id_fk" FOREIGN KEY ("tag_id") REFERENCES "public"."node_tags"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "node_tag_assignments" ADD CONSTRAINT "node_tag_assignments_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "node_tags" ADD CONSTRAINT "node_tags_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "sheet_cells" ADD CONSTRAINT "sheet_cells_tab_id_sheet_tabs_id_fk" FOREIGN KEY ("tab_id") REFERENCES "public"."sheet_tabs"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "sheet_cells" ADD CONSTRAINT "sheet_cells_sheet_node_id_sheets_node_id_fk" FOREIGN KEY ("sheet_node_id") REFERENCES "public"."sheets"("node_id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "sheet_cells" ADD CONSTRAINT "sheet_cells_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "sheet_tabs" ADD CONSTRAINT "sheet_tabs_sheet_node_id_sheets_node_id_fk" FOREIGN KEY ("sheet_node_id") REFERENCES "public"."sheets"("node_id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "sheet_tabs" ADD CONSTRAINT "sheet_tabs_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "sheets" ADD CONSTRAINT "sheets_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "sheets" ADD CONSTRAINT "sheets_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "sheets" ADD CONSTRAINT "sheets_sheet_workbook_id_sheet_workbooks_id_fk" FOREIGN KEY ("sheet_workbook_id") REFERENCES "public"."sheet_workbooks"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "documents_document_state_idx" ON "documents" USING btree ("document_state_id");
--> statement-breakpoint
CREATE INDEX "documents_workspace_idx" ON "documents" USING btree ("workspace_id","node_id");
--> statement-breakpoint
CREATE INDEX "node_comments_node_idx" ON "node_comments" USING btree ("node_id","created_at");
--> statement-breakpoint
CREATE INDEX "node_comments_workspace_idx" ON "node_comments" USING btree ("workspace_id","node_id");
--> statement-breakpoint
CREATE INDEX "node_comments_author_idx" ON "node_comments" USING btree ("author_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "node_comments_source_key_idx" ON "node_comments" USING btree ("node_id","source","source_key") WHERE "node_comments"."source_key" is not null;
--> statement-breakpoint
CREATE INDEX "node_tag_assignments_tag_idx" ON "node_tag_assignments" USING btree ("tag_id","node_id");
--> statement-breakpoint
CREATE INDEX "node_tag_assignments_workspace_idx" ON "node_tag_assignments" USING btree ("workspace_id","node_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "node_tags_workspace_lower_name_idx" ON "node_tags" USING btree ("workspace_id",lower("name"));
--> statement-breakpoint
CREATE INDEX "sheet_cells_sheet_idx" ON "sheet_cells" USING btree ("sheet_node_id","row_key","col_key");
--> statement-breakpoint
CREATE INDEX "sheet_cells_workspace_idx" ON "sheet_cells" USING btree ("workspace_id","sheet_node_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "sheet_tabs_sheet_tab_key_idx" ON "sheet_tabs" USING btree ("sheet_node_id","tab_key");
--> statement-breakpoint
CREATE UNIQUE INDEX "sheet_tabs_sheet_position_idx" ON "sheet_tabs" USING btree ("sheet_node_id","position");
--> statement-breakpoint
CREATE INDEX "sheet_tabs_workspace_idx" ON "sheet_tabs" USING btree ("workspace_id","sheet_node_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "sheets_sheet_workbook_idx" ON "sheets" USING btree ("sheet_workbook_id");
--> statement-breakpoint
CREATE INDEX "sheets_workspace_idx" ON "sheets" USING btree ("workspace_id","node_id");
--> statement-breakpoint
ALTER TABLE "document_states" ADD COLUMN "node_id" uuid;
--> statement-breakpoint
ALTER TABLE "sheet_workbooks" ADD COLUMN "node_id" uuid;
--> statement-breakpoint
ALTER TABLE "pdf_annotations" ADD COLUMN "workspace_id" uuid;
--> statement-breakpoint
ALTER TABLE "pdf_annotations" ADD COLUMN "node_id" uuid;
--> statement-breakpoint
update pdf_annotations p
set workspace_id = w.id
from workspaces w
where w.owner_id = p.user_id and w.kind = 'personal' and w.deleted_at is null;
--> statement-breakpoint
insert into nodes (id, owner_id, workspace_id, parent_id, kind, name, version, created_at, updated_at)
select (select (substr(h,1,8)||'-'||substr(h,9,4)||'-8'||substr(h,14,3)||'-'||substr('89ab', (('x'||substr(h,17,1))::bit(4)::integer & 3) + 1, 1)||substr(h,18,3)||'-'||substr(h,21,12))::uuid
       from (select encode(sha256(convert_to('dockflow-node-file:' || g.user_id || ':pdf:' || g.file_key, 'UTF8')), 'hex') as h) s),
  g.user_id, g.workspace_id, null, 'pdf',
  case when exists (
      select 1 from nodes n
      where n.owner_id = g.user_id and n.parent_id is null and n.deleted_at is null
        and lower(n.name) = lower(g.base_name))
    then g.base_name || ' (pdf ' || substr(md5(g.file_key), 1, 8) || ')'
    else g.base_name end,
  1, now(), now()
from (
  select distinct user_id, file_key, workspace_id,
    coalesce(nullif(regexp_replace(file_key, '^(path|url|untitled):', ''), ''), 'Untitled PDF') as base_name
  from pdf_annotations
) g
on conflict (id) do nothing;
--> statement-breakpoint
update pdf_annotations p
set node_id = (select (substr(h,1,8)||'-'||substr(h,9,4)||'-8'||substr(h,14,3)||'-'||substr('89ab', (('x'||substr(h,17,1))::bit(4)::integer & 3) + 1, 1)||substr(h,18,3)||'-'||substr(h,21,12))::uuid
       from (select encode(sha256(convert_to('dockflow-node-file:' || p.user_id || ':pdf:' || p.file_key, 'UTF8')), 'hex') as h) s);
--> statement-breakpoint
ALTER TABLE "pdf_annotations" ALTER COLUMN "workspace_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "pdf_annotations" ALTER COLUMN "node_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "document_states" ADD CONSTRAINT "document_states_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "sheet_workbooks" ADD CONSTRAINT "sheet_workbooks_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "pdf_annotations" ADD CONSTRAINT "pdf_annotations_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "pdf_annotations" ADD CONSTRAINT "pdf_annotations_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "document_states_node_idx" ON "document_states" USING btree ("node_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "sheet_workbooks_node_idx" ON "sheet_workbooks" USING btree ("node_id");
--> statement-breakpoint
CREATE INDEX "pdf_annotations_node_idx" ON "pdf_annotations" USING btree ("node_id","page");
--> statement-breakpoint
CREATE INDEX "pdf_annotations_workspace_idx" ON "pdf_annotations" USING btree ("workspace_id","user_id");
--> statement-breakpoint
update document_states d
set node_id = n.id
from nodes n
where n.id = (select (substr(h,1,8)||'-'||substr(h,9,4)||'-8'||substr(h,14,3)||'-'||substr('89ab', (('x'||substr(h,17,1))::bit(4)::integer & 3) + 1, 1)||substr(h,18,3)||'-'||substr(h,21,12))::uuid
       from (select encode(sha256(convert_to('dockflow-node:' || d.user_id || ':document:' || d.id::text, 'UTF8')), 'hex') as h) s)
  and n.owner_id = d.user_id;
--> statement-breakpoint
update sheet_workbooks s
set node_id = n.id
from nodes n
where n.id = (select (substr(h,1,8)||'-'||substr(h,9,4)||'-8'||substr(h,14,3)||'-'||substr('89ab', (('x'||substr(h,17,1))::bit(4)::integer & 3) + 1, 1)||substr(h,18,3)||'-'||substr(h,21,12))::uuid
       from (select encode(sha256(convert_to('dockflow-node:' || s.user_id || ':sheet:' || s.id::text, 'UTF8')), 'hex') as h) s)
  and n.owner_id = s.user_id;
--> statement-breakpoint
insert into documents (node_id, workspace_id, document_state_id, mode, plaintext, word_count, created_at, updated_at)
select d.node_id, d.workspace_id, d.id, d.mode,
  coalesce(d.source_text, ''),
  case when coalesce(trim(d.source_text), '') = '' then 0
    else array_length(regexp_split_to_array(trim(d.source_text), '\s+'), 1) end,
  d.created_at, d.updated_at
from document_states d
where d.node_id is not null
on conflict (node_id) do nothing;
--> statement-breakpoint
insert into node_comments (id, node_id, workspace_id, author_id, author_name, body, quote, source, source_key, resolved_at, created_at, updated_at)
select (select (substr(h,1,8)||'-'||substr(h,9,4)||'-8'||substr(h,14,3)||'-'||substr('89ab', (('x'||substr(h,17,1))::bit(4)::integer & 3) + 1, 1)||substr(h,18,3)||'-'||substr(h,21,12))::uuid
       from (select encode(sha256(convert_to('dockflow-node-comment:' || d.node_id::text || ':document:' || coalesce(c->>'id', md5(c::text)), 'UTF8')), 'hex') as h) s),
  d.node_id, d.workspace_id, d.user_id, coalesce(c->>'author', ''),
  c->>'text', coalesce(c->>'quote', ''), 'document', c->>'id',
  case when (c->>'resolved')::boolean then d.updated_at end,
  coalesce((c->>'createdAt')::timestamptz, d.created_at), d.updated_at
from document_states d
cross join lateral jsonb_array_elements(
  case when jsonb_typeof(d.settings->'comments') = 'array' then d.settings->'comments' else '[]'::jsonb end) c
where d.node_id is not null and coalesce(trim(c->>'text'), '') <> ''
on conflict (node_id, source, source_key) where source_key is not null do nothing;
--> statement-breakpoint
insert into sheets (node_id, workspace_id, sheet_workbook_id, tab_count, cell_count, created_at, updated_at)
select s.node_id, s.workspace_id, s.id, 0, 0, s.created_at, s.updated_at
from sheet_workbooks s
where s.node_id is not null
on conflict (node_id) do nothing;
--> statement-breakpoint
insert into sheet_tabs (id, sheet_node_id, workspace_id, tab_key, name, position, row_count, column_count, is_hidden, created_at, updated_at)
select (select (substr(h,1,8)||'-'||substr(h,9,4)||'-8'||substr(h,14,3)||'-'||substr('89ab', (('x'||substr(h,17,1))::bit(4)::integer & 3) + 1, 1)||substr(h,18,3)||'-'||substr(h,21,12))::uuid
       from (select encode(sha256(convert_to('dockflow-sheet-tab:' || s.node_id::text || ':' || tab.key, 'UTF8')), 'hex') as h) s),
  s.node_id, s.workspace_id, tab.key,
  coalesce(tab.value->>'name', tab.key),
  coalesce(array_position(
    array(select jsonb_array_elements_text(s.workbook->'sheetOrder')), tab.key) - 1, 0),
  greatest(1, coalesce((tab.value->>'rowCount')::integer, 1000)),
  greatest(1, coalesce((tab.value->>'columnCount')::integer, 26)),
  coalesce((tab.value->>'hidden')::integer, 0) <> 0,
  s.created_at, s.updated_at
from sheet_workbooks s
cross join lateral jsonb_each(
  case when jsonb_typeof(s.workbook->'sheets') = 'object' then s.workbook->'sheets' else '{}'::jsonb end) tab
where s.node_id is not null
on conflict (sheet_node_id, tab_key) do nothing;
--> statement-breakpoint
insert into sheet_cells (tab_id, sheet_node_id, workspace_id, row_key, col_key, input, value_text, value_number, value_boolean, format, created_at, updated_at)
select t.id, s.node_id, s.workspace_id, row_entry.key::integer, col_entry.key::integer,
  case when coalesce(col_entry.value->>'f', '') <> '' then col_entry.value->>'f'
       else col_entry.value->>'v' end,
  case when jsonb_typeof(col_entry.value->'v') = 'string' then col_entry.value->>'v' end,
  case when jsonb_typeof(col_entry.value->'v') = 'number' then (col_entry.value->>'v')::double precision end,
  case when jsonb_typeof(col_entry.value->'v') = 'boolean' then (col_entry.value->>'v')::boolean end,
  col_entry.value->'s',
  s.created_at, s.updated_at
from sheet_workbooks s
join sheet_tabs t on t.sheet_node_id = s.node_id
cross join lateral jsonb_each(
  case when jsonb_typeof(s.workbook->'sheets'->t.tab_key->'cellData') = 'object'
    then s.workbook->'sheets'->t.tab_key->'cellData' else '{}'::jsonb end) row_entry
cross join lateral jsonb_each(
  case when jsonb_typeof(row_entry.value) = 'object' then row_entry.value else '{}'::jsonb end) col_entry
where s.node_id is not null
  and row_entry.key ~ '^[0-9]+$' and col_entry.key ~ '^[0-9]+$'
  and (coalesce(col_entry.value->>'f', '') <> '' or col_entry.value ? 'v' or col_entry.value ? 's')
on conflict (tab_id, row_key, col_key) do nothing;
--> statement-breakpoint
update sheets sh
set tab_count = (select count(*) from sheet_tabs t where t.sheet_node_id = sh.node_id),
    cell_count = (select count(*) from sheet_cells c where c.sheet_node_id = sh.node_id);
--> statement-breakpoint
delete from search_chunks where node_id is null;
--> statement-breakpoint
delete from search_chunks c
using (
  select id, row_number() over (
    partition by user_id, node_id, chunk_index order by updated_at desc, id desc) as rn
  from search_chunks
) d
where c.id = d.id and d.rn > 1;
--> statement-breakpoint
DROP INDEX IF EXISTS "search_chunks_entity_chunk_idx";
--> statement-breakpoint
ALTER TABLE "search_chunks" DROP COLUMN "entity_type";
--> statement-breakpoint
ALTER TABLE "search_chunks" DROP COLUMN "entity_id";
--> statement-breakpoint
ALTER TABLE "search_chunks" ALTER COLUMN "node_id" SET NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX "search_chunks_node_chunk_idx" ON "search_chunks" USING btree ("user_id","node_id","chunk_index");
--> statement-breakpoint
select set_config('app.append_only_purge', 'on', true);
delete from file_versions fv where not exists (select 1 from nodes n where n.id = fv.node_id) or not exists (select 1 from workspaces w where w.id = fv.workspace_id);
--> statement-breakpoint
delete from media_derivatives md where not exists (select 1 from nodes n where n.id = md.node_id) or not exists (select 1 from workspaces w where w.id = md.workspace_id);
--> statement-breakpoint
ALTER TABLE "file_versions" ADD CONSTRAINT "file_versions_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "file_versions" ADD CONSTRAINT "file_versions_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "media_derivatives" ADD CONSTRAINT "media_derivatives_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "media_derivatives" ADD CONSTRAINT "media_derivatives_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
-- Tenant RLS for the subtype/satellite tables, verbatim from
-- packages/server/src/db/node-subtypes-rls-sql.ts (db:push applies
-- the same SQL):
do $$
begin
if exists (select from pg_tables where schemaname = 'public' and tablename = 'documents') then
  execute 'alter table public.documents enable row level security';
  execute 'drop policy if exists documents_tenant_member_all on public.documents';
  execute format('create policy documents_tenant_member_all on public.documents as permissive for all to public using (%s) with check (%s)', $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
end if;
if exists (select from pg_tables where schemaname = 'public' and tablename = 'sheets') then
  execute 'alter table public.sheets enable row level security';
  execute 'drop policy if exists sheets_tenant_member_all on public.sheets';
  execute format('create policy sheets_tenant_member_all on public.sheets as permissive for all to public using (%s) with check (%s)', $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
end if;
if exists (select from pg_tables where schemaname = 'public' and tablename = 'sheet_tabs') then
  execute 'alter table public.sheet_tabs enable row level security';
  execute 'drop policy if exists sheet_tabs_tenant_member_all on public.sheet_tabs';
  execute format('create policy sheet_tabs_tenant_member_all on public.sheet_tabs as permissive for all to public using (%s) with check (%s)', $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
end if;
if exists (select from pg_tables where schemaname = 'public' and tablename = 'sheet_cells') then
  execute 'alter table public.sheet_cells enable row level security';
  execute 'drop policy if exists sheet_cells_tenant_member_all on public.sheet_cells';
  execute format('create policy sheet_cells_tenant_member_all on public.sheet_cells as permissive for all to public using (%s) with check (%s)', $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
end if;
if exists (select from pg_tables where schemaname = 'public' and tablename = 'node_comments') then
  execute 'alter table public.node_comments enable row level security';
  execute 'drop policy if exists node_comments_tenant_member_all on public.node_comments';
  execute format('create policy node_comments_tenant_member_all on public.node_comments as permissive for all to public using (%s) with check (%s)', $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
end if;
if exists (select from pg_tables where schemaname = 'public' and tablename = 'node_tags') then
  execute 'alter table public.node_tags enable row level security';
  execute 'drop policy if exists node_tags_tenant_member_all on public.node_tags';
  execute format('create policy node_tags_tenant_member_all on public.node_tags as permissive for all to public using (%s) with check (%s)', $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
end if;
if exists (select from pg_tables where schemaname = 'public' and tablename = 'node_tag_assignments') then
  execute 'alter table public.node_tag_assignments enable row level security';
  execute 'drop policy if exists node_tag_assignments_tenant_member_all on public.node_tag_assignments';
  execute format('create policy node_tag_assignments_tenant_member_all on public.node_tag_assignments as permissive for all to public using (%s) with check (%s)', $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
end if;
if exists (select from pg_tables where schemaname = 'public' and tablename = 'pdf_annotations') then
  execute 'alter table public.pdf_annotations enable row level security';
  execute 'drop policy if exists pdf_annotations_tenant_member_all on public.pdf_annotations';
  execute format('create policy pdf_annotations_tenant_member_all on public.pdf_annotations as permissive for all to public using (%s) with check (%s)', $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$, $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
end if;
end $$;
--> statement-breakpoint
-- Canonical RLS enforcement refresh (internal-table revoke list
-- gains the subtype/satellite tables):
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
       where schemaname = 'public' and tablename = any (array['account', 'audit_events', 'blender_scenes', 'browser_bookmarks', 'browser_downloads', 'browser_history', 'browser_sessions', 'cad_designs', 'chat_messages', 'clipboard_items', 'conversation_participants', 'conversations', 'db_connections', 'db_export_schedules', 'diagrams', 'doc_snapshots', 'doc_updates', 'doc_versions', 'document_states', 'documents', 'github_connections', 'jobs', 'keychain_items', 'keychain_vaults', 'layouts', 'music_acquisitions', 'music_history', 'music_playlists', 'music_podcast_bookmarks', 'music_podcast_episodes', 'music_podcasts', 'music_queue', 'music_stations', 'music_tracks', 'node_comments', 'node_shares', 'node_tag_assignments', 'node_tags', 'outbox_deliveries', 'outbox_events', 'pdf_annotations', 'presentations', 'session', 'share_links', 'sheet_cells', 'sheet_tabs', 'sheet_workbooks', 'sheets', 'ssh_hosts', 'user', 'user_active_host', 'user_settings', 'verification', 'video_bookmarks', 'video_library_items', 'video_playlists'])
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
--> statement-breakpoint
-- updated_at triggers (database.md §13) for the new tables;
-- db:push converges the same registry (updated-at-trigger-sql.ts).
DROP TRIGGER IF EXISTS documents_set_updated_at ON "documents";
--> statement-breakpoint
CREATE TRIGGER documents_set_updated_at BEFORE UPDATE ON "documents" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS sheets_set_updated_at ON "sheets";
--> statement-breakpoint
CREATE TRIGGER sheets_set_updated_at BEFORE UPDATE ON "sheets" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS sheet_tabs_set_updated_at ON "sheet_tabs";
--> statement-breakpoint
CREATE TRIGGER sheet_tabs_set_updated_at BEFORE UPDATE ON "sheet_tabs" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS sheet_cells_set_updated_at ON "sheet_cells";
--> statement-breakpoint
CREATE TRIGGER sheet_cells_set_updated_at BEFORE UPDATE ON "sheet_cells" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS node_comments_set_updated_at ON "node_comments";
--> statement-breakpoint
CREATE TRIGGER node_comments_set_updated_at BEFORE UPDATE ON "node_comments" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
--> statement-breakpoint
DROP TRIGGER IF EXISTS node_tags_set_updated_at ON "node_tags";
--> statement-breakpoint
CREATE TRIGGER node_tags_set_updated_at BEFORE UPDATE ON "node_tags" FOR EACH ROW EXECUTE FUNCTION dockflow_set_updated_at();
