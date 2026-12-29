# Project Management app — plan + contracts

Status: plan only, deferred (PLAN DECISIONS row 143; do not implement until approved). Parity checklist:
`.agents/notes/requirements/project-management.md` (175 items, 0 checked).
Reference union Jira/Linear/Asana/ClickUp/MS Project/Monday/Notion.
Dependency choices to discuss with the maintainer before adding any (standing rule);
default plan adds **zero new deps** — verified in `package.json`
2026-12-28: `@dnd-kit/core|sortable|utilities`, `@tanstack/react-query|
react-table|react-virtual`, `@xyflow/react`, `@tiptap/*`, `date-fns`.

## Principles (binding Dockflow rules applied)
- Server-side processing; client renders. Scheduling, query language,
  reports, automations, import mapping run on server.
- Whole API as MCP: every `pm.*` tRPC procedure auto-exposed; agents are
  assignees through same API/permissions/confirmation gates.
- Ultracustomizable, no profile/person special cases: statuses, fields,
  workflows, views, colours are data (theme/settings layers), not code.
- Content-focused panel, no secondary header; tools in titlebar toolbar,
  context menus target-aware, omnibar + command palette contributions.
- Persists Postgres per account + localStorage UI state; EN/CS/SK.
- Aligns with database-design research: shared schema, workspace scoping,
  composite FKs, timestamptz, text+CHECK kinds, JSONB sparse payloads with
  `schema_version`, indexed FKs, soft delete only for trash-able entities,
  append-only activity/audit log, idempotency keys on mutations.

## Data model (contract, `packages/client/src/db/project-management-schema.ts`)
All ids UUIDv7 (app-generated until DB default proven), `created_at/
updated_at timestamptz`, `revision int` optimistic concurrency,
`deleted_at` where trash-able. Scoping: `workspace_id` on every row;
until workspace tables land (DB slice), `owner_id` = account and
workspace = implicit personal workspace — migration path documented,
queries always scope by both columns from day one.

- `pm_workspaces` id, owner_id, name, slug unique(owner,slug), icon, colour
- `pm_workspace_members` workspace_id, user_id, role
  CHECK(admin|manager|member|guest|viewer), PK(workspace,user)
- `pm_projects` id, workspace_id, key (unique per workspace, immutable),
  name, description, type, status, health, lead_id, colour, icon,
  start/due dates, archived_at, settings jsonb(schema_version)
- `pm_project_members` project_id, user_id, role, PK pair
- `pm_statuses` id, project_id nullable(=workspace template), name,
  category CHECK(todo|doing|done), colour, position, wip_limit
- `pm_workflows` id, workspace_id, name, version; `pm_workflow_transitions`
  workflow_id, from_status_id, to_status_id, name, guards jsonb,
  required_fields jsonb, post_actions jsonb
- `pm_tasks` id, workspace_id, project_id, key_seq int (unique project+seq,
  human key `KEY-seq`), parent_id self-FK, type, title, description jsonb
  (Tiptap doc), status_id, priority CHECK(lowest|low|medium|high|highest),
  assignee_id nullable, assignee_agent text nullable (exactly one),
  reporter_id, start_at, due_at, estimate_points numeric, estimate_minutes,
  progress_pct, sprint_id, epic_id, position numeric (fractional rank),
  labels via join, custom jsonb(schema_version, validated vs field defs),
  resolution, completed_at, deleted_at
- `pm_task_dependencies` task_id, depends_on_id, kind
  CHECK(blocks|relates|duplicates|clones), dep_type CHECK(FS|SS|FF|SF),
  lag_minutes, PK(task,depends,kind); cycle check server-side
- `pm_labels` / `pm_task_labels`; `pm_components` / `pm_task_components`
- `pm_custom_fields` id, workspace/project scope, name, kind CHECK(...§2),
  options jsonb, required, position; values in `pm_tasks.custom` JSONB,
  promoted to columns/indexes when filtered hot (expression indexes)
- `pm_sprints` id, project_id, name, goal, starts_at, ends_at,
  state CHECK(planned|active|completed), capacity_points
- `pm_milestones`, `pm_releases` project_id, name, due_at, state, notes
- `pm_comments` id, task_id, author_id, body jsonb, parent_id, resolved_at
- `pm_attachments` id, task_id, name, mime, size, object_key (bytes in
  object storage/content-addressed, never PG), uploaded_by
- `pm_activity` append-only: id, workspace_id, task_id/project_id, actor,
  kind, field, before/after jsonb, at; index (task,at), (workspace,at)
- `pm_time_logs` task_id, user_id, minutes, started_at, billable, note
- `pm_views` id, owner_id, project_id nullable, kind
  CHECK(board|list|backlog|timeline|calendar|roadmap|workload|dashboard|
  my-work|graph|gallery), name, config jsonb(schema_version: filters,
  grouping, sorting, columns, swimlanes), shared bool, position
- `pm_automations` id, project_id, name, trigger jsonb, conditions jsonb,
  actions jsonb, enabled, last_run_at, error_count
- `pm_goals` / `pm_goal_links` (goal<->project/task progress rollup)
- `pm_portfolios` / `pm_portfolio_projects`
- `pm_notifications` user_id, kind, task_id, read_at, snoozed_until
- `pm_task_links` task_id, target_kind CHECK(file|commit|pr|document|
  sheet|diagram|agent|calendar|db-row|url), target_ref text, label
- Indexes: every FK; (project,status,position), (assignee,due),
  (workspace,due) partial deleted_at IS NULL; tsvector title+description.

## API contract (tRPC `pm.*`, auto-MCP, zod in/out, cursor pagination)
- Workspaces/projects: list/get/create/update/archive/delete/duplicate,
  members add/remove/setRole, templates list/apply/save
- Tasks: list(query)/get/create/update/move(status+position)/bulkUpdate/
  delete/restore/duplicate/convertSubtask, dependencies add/remove,
  labels/components set, customFields defs CRUD + setValue
- Workflow: statuses CRUD/reorder, transitions list/apply(guards enforced),
  workflow get/update (versioned)
- Sprints/milestones/releases CRUD, sprint start/complete(carry-over opts)
- Comments/attachments/timeLogs CRUD; activity list(task|project|user)
- Views CRUD + `pm.query` (filter AST -> SQL, saved queries), search
- Reports: burndown, velocity, cycleTime, cfd, workload, overdue,
  createdVsResolved, sla — server-computed, range+project args
- Scheduling: `pm.schedule.compute(projectId)` -> dates/critical/float,
  `pm.schedule.level`, baselines create/compare, EVM report
- Automations CRUD + dryRun + runLog; webhooks CRUD (signed, retry)
- Import/export: importPreview(source, mapping) / importApply(job),
  export(project|workspace, format); jobs async with progress
- Notifications list/markRead/snooze; myWork; inbox
- Every mutation: authz check (workspace+project role), revision check
  (409 on stale, client save-queue retry), activity row, automation
  trigger evaluation, idempotency key accepted.

## Client contract
- `packages/client/src/panels/ProjectsPanel.tsx` shell; view components in
  `packages/client/src/components/projects/` (board, list, timeline, calendar, backlog,
  task-detail, project-overview, dashboard, my-work) — one function/file,
  kebab-case, shared primitives from existing ui/hairline sets, icon sizes
  from shared tokens, spacing token only.
- State: TanStack Query server state, Zustand UI state (selected view,
  filters draft, selection), localStorage persist UI prefs per account.
- Drag: existing @dnd-kit; keyboard move alternative mandatory.
- Task detail: side panel/drawer in-panel (content), titlebar actions via
  toolbar focus registry; context targets `pm-task|pm-project|pm-column`.
- Omnibar: create task, search key/title, jump project; keybindings
  registry entries (c create, / search, g b board…), rebindable.

## Slices (each: contract update, atomic commits, PR into dev, parity flips)
1. Foundation: schema+migration, pm CRUD workspaces/projects/tasks/statuses,
   permissions, activity, panel shell + list view + task detail. (~25 boxes)
2. Board + backlog + drag/rank + bulk edit + labels/components/priority.
3. Custom fields + saved views/filters/query AST + search + my-work/inbox.
4. Comments/mentions/attachments/notifications/watchers, real-time updates.
5. Sprints/epics/milestones/releases + burndown/velocity/cycle-time reports.
6. Timeline/Gantt + dependencies FS/SS/FF/SF + critical path + baselines.
7. Scheduling engine depth: calendars, constraints, levelling, EVM, WBS.
8. Automations + webhooks + forms intake + email-in.
9. Portfolios/goals/OKR + workload/capacity + people/teams/roles depth.
10. Integrations: GitHub sync, calendar sync, importers/exporters.
11. Docs/wiki/whiteboard embeds, decision log, RAID, dashboards depth.
12. Personal productivity, SLA/approvals, audit/admin, verification harness.

## Decisions for the maintainer (defaults chosen, confirm at slice 1)
D1 Name/key: panel "Projects", task keys `KEY-123` (Jira-style). Default yes.
D2 Workspace model now vs personal-only first: schema workspace-ready,
   UI personal workspace first. Default yes (avoids migration pain).
D3 Agent assignees first-class (assignee_agent) from slice 1. Default yes.
D4 Gantt build own (server schedule + SVG client) vs library: own, no dep.
D5 Query language JQL-like text vs filter-AST only: AST first, text later.
D6 Time tracking in slice 1 fields, timers slice 5. Default yes.
D7 Importers priority order: CSV, Trello, Jira, Linear, Asana, ClickUp.

## Alignment with foundations landing 2026-12-28 (reuse, do not duplicate)
DB slices in flight/landed after this plan was written change slice 1:
- **Workspaces/RLS (row 118):** generic `workspaces` +
  `workspace_members` + RLS is the tenant model. Do **not** create
  `pm_workspaces`/`pm_workspace_members`; PM tables carry `workspace_id`
  FK to generic workspaces, project roles in `pm_project_members` only.
  D2 is therefore settled by the platform, not a PM choice.
- **Audit/outbox (row 116):** `pm_activity` is a projection/view over
  generic `audit_events`; mutations write audit + `outbox_events` in the
  same transaction (automations/webhooks/notifications consume outbox,
  never poll). No separate PM activity writer.
- **Blobs (row 136/DB-8):** attachments reference generic
  `blobs`/`file_versions`; `pm_attachments` keeps task link + display
  metadata only, no `object_key` of its own.
- **Search (row 120):** task title/description/comments index into generic
  `search_chunks` in the same transaction; no PM tsvector column.
- **Nodes (row 119):** projects/tasks are node kinds for trash/links/
  permissions where the generic mechanism fits; PM tables keep domain
  columns, identity/trash via nodes.
- **Migrations (row 121):** schema ships as a checked-in Drizzle
  migration (`db:generate`), never `db:push` in production.
- **Custom links (row 194 plan):** every `pm.*` action and
  project/task/view open intent is linkable by generation; no PM-only
  URL scheme.
- **Multipackage (row 91, plan only):** if approved before slice 1, PM
  lands as `plugins/projects/` (components/ + functions/); until then
  current `packages/client/src/panels` + `packages/client/src/components/projects/` layout. Either way
  persisted ids (`projects` panel, `pm.*` procedures) are frozen now.

## Slice 1 acceptance (gate before parity boxes flip)
- Migration applies on fresh DB and on dev-shaped DB; RLS cross-tenant
  test: another workspace member sees zero PM rows (fail-closed).
- Task create/update/move: revision conflict returns 409, audit+outbox
  rows exist in same transaction, search chunk updated, idempotency-key
  replay creates no duplicate.
- Human key `KEY-seq` unique under concurrent creates (DB constraint,
  not app check).
- Panel: list + task detail render headless with zero console errors;
  keyboard-only create/edit/move path works; EN/CS/SK keys complete.
- MCP catalogue lists every `pm.*` procedure with correct safety class.
