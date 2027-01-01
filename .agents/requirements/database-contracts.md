# Plan + contract: database contracts (nodes, workspaces, RLS, JSONB, migrations, outbox, search, blobs) <!-- req:database-contracts-0001 -->

Preserved contract detail (former plan: database-contracts.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:database-contracts-0002 -->

Status: governing contract, built slice by slice (§13); remaining DB wiring is in PLAN TODO. <!-- req:database-contracts-0003 -->
Positive statements only; this file is the contract the code is built
against and is updated in the same change whenever reality moves.
Evidence base: deep-research report
`~/workspace/research_notes/database-design-20261227-2302/report.md`
(index-only confidence; benchmark magnitudes are the cited sources',
directions are the load-bearing part). Plain PostgreSQL stays
(ADR-0002); Drizzle stays; Better Auth stays (ADR-0004).

## 0. Where the schema stands today (2026-12-28, dev `ebd8889e`) <!-- req:database-contracts-0004 -->

- Stack: embedded PostgreSQL (`.postgres-data/`), `drizzle-orm` <!-- req:database-contracts-0005 -->
  0.45.4 + `drizzle-kit` 0.31.11, `pg` Pool via
  `drizzle-orm/node-postgres` (`packages/client/src/db/index.ts`), Better Auth 1.7.
- ~35 tables in `packages/client/src/db/{schema,auth-schema,browser-schema, <!-- req:database-contracts-0006 -->
  clipboard-schema,document-schema,github-auth-schema,
  keychain-schema,pdf-schema}.ts`. Every app table is scoped by
  `user_id text` FK → `user.id` (Better Auth text ids) `ON DELETE
  CASCADE`; entity PKs are `serial`; document-like tables
  (`diagrams`, `illustrator_documents`, `presentations`,
  `sheet_workbooks`, `blender_scenes`, `cad_designs`,
  `document_states`) are `id + user_id + name + opaque jsonb payload
  + timestamps`; settings/layouts/browser-session/music-queue are <!-- req:database-contracts-0007 -->
  one-row-per-user jsonb; music/video are partially normalized with <!-- req:database-contracts-0008 -->
  jsonb extension columns; bytes live on disk (`data/music/objects`,
  video paths) with path strings in rows.
- Schema changes ship via `db:push`; no `packages/server/src/db/migrations/` migrations <!-- req:database-contracts-0009 -->
  directory exists yet. Indexes are sparse (music tracks,
  document_states, auth). Save conflicts use the `baseUpdatedAt`
  precondition (async-ownership contract). Timestamps are
  `timestamptz` in app tables, zone-less in Better Auth tables.
- The whole tRPC API is exposed as MCP (ADR-0028), so every table is <!-- req:database-contracts-0010 -->
  reachable by token-authenticated agents at human permission level:
  isolation, audit and idempotency are API-surface contracts, not
  internal niceties.

Target shape, one sentence each: one shared schema with <!-- req:database-contracts-0011 -->
`workspace_id` on every tenant-owned row and RLS as defense-in-depth;
one `nodes` identity table for everything in the desktop/filesystem
with 1:1 subtype tables; CRUD current state plus append-only logs
only where history is the product; normalized columns for anything
filtered/joined/constrained, versioned JSONB for app-owned payloads;
content-addressed blobs outside Postgres; transactional outbox for
realtime/indexing/jobs; generated, reviewed migrations only.

## 1. Global conventions (every new table, every touched table) <!-- req:database-contracts-0012 -->

- **IDs.** New user-visible entities: UUIDv7 primary keys (`uuid` <!-- req:database-contracts-0013 -->
  column, generated in app code — client-generatable, time-sortable,
  non-enumerable; PG18 `uuidv7()` adopted when the embedded cluster
  reaches it). Internal append-only tables (`audit_events`,
  `outbox_events`, `doc_updates`, `jobs`, `search_chunks`): `bigint
  GENERATED ALWAYS AS IDENTITY`. Better Auth `user.id` stays `text`;
  `user_id` FKs stay `text`. Existing `serial` PKs stay until their
  table migrates to a node subtype (§3), where the node UUID becomes
  the public id and the serial is dropped in the contract step.
- **Timestamps.** `timestamptz` for every instant, Drizzle <!-- req:database-contracts-0014 -->
  `timestamp({ withTimezone: true })` spelled out; session
  `TimeZone='UTC'` for app and migrator roles. `created_at DEFAULT
  now()`; `updated_at` maintained by a shared trigger function (DB
  truth — raw SQL and jobs bypass ORM `$onUpdate`). Better Auth
  tables gain `withTimezone` in the baseline migration (§7).
- **Optimistic concurrency.** Every user-editable row carries <!-- req:database-contracts-0015 -->
  `version int NOT NULL DEFAULT 1`, incremented on update;
  conditional writes use `WHERE version = $expected`, conflict →
  tRPC `CONFLICT` with the current version (the `baseUpdatedAt`
  precondition evolves into `baseVersion`; `baseUpdatedAt` keeps
  working until each procedure migrates). Settings/layout saves keep
  the revisioned save queue client-side.
- **Kinds/statuses.** `text` + `CHECK` (kinds grow with new apps; <!-- req:database-contracts-0016 -->
  enum removal needs a type rebuild). Where the set is
  plugin-extensible (`nodes.kind`), the CHECK lists built-in kinds
  and the app registry validates extension kinds — recorded as
  decision D11 (§14) with that as the proposed default.
- **Constraints are the contract.** `NOT NULL` aggressively; `CHECK` <!-- req:database-contracts-0017 -->
  for row-local rules; `UNIQUE` for natural keys and idempotency;
  FK `ON DELETE` chosen per relationship (CASCADE owned children,
  RESTRICT referenced catalogues, SET NULL only where history must
  survive). Every FK column gets an index (Postgres does not create
  one). SQLSTATEs (23505/23503/23514) map to API errors by constraint
  name, never by parsing messages.
- **Naming.** `snake_case`, plural tables, `_id` FKs, `_at` <!-- req:database-contracts-0018 -->
  timestamptz, `is_/has_` booleans, `text` over `varchar(n)`, money
  as integer minor units. Schema files split per domain under
  `packages/client/src/db/schema/{identity,workspace,nodes,docs,chat,media,git,
  system}.ts` re-exported from `packages/client/src/db/schema.ts` as tables move;
  one public Postgres schema (`public`) until a privilege boundary
  needs `app`/`system` split.
- **Soft delete is a trash feature, scoped to `nodes`** (§3). <!-- req:database-contracts-0019 -->
  Sessions, tokens, jobs, outbox rows, presence: hard delete.
  Account/workspace erasure is a separate hard-delete pipeline (§2).

## 2. Workspaces: the tenant boundary <!-- req:database-contracts-0020 -->

Tenant = workspace. Every user owns exactly one personal workspace, <!-- req:database-contracts-0021 -->
created in the same transaction as the user row (Better Auth
`databaseHooks.user.create.after`, backfilled for existing users in
slice DB-2); shared workspaces are the same tables with more
members. "My stuff" and "shared stuff" run one code path.

<!-- req:database-contracts-0022 -->

```sql
workspaces(id uuid PK, kind text CHECK (kind IN ('personal','shared')),
  name text, slug text, owner_id text FK->user,
  storage_bytes bigint NOT NULL DEFAULT 0,  -- logical quota counter, §10
  created_at, updated_at, deleted_at)
  UNIQUE (owner_id) WHERE kind='personal' AND deleted_at IS NULL
workspace_members(workspace_id uuid FK, user_id text FK,
  role text CHECK (role IN ('owner','admin','editor','viewer')),
  created_at, PRIMARY KEY (workspace_id, user_id))
  index (user_id, workspace_id)
```

Rules: <!-- req:database-contracts-0023 -->

- Every tenant-owned table carries `workspace_id uuid NOT NULL` FK, <!-- req:database-contracts-0024 -->
  leading composite indexes `(workspace_id, …)`, per-tenant uniques
  `UNIQUE(workspace_id, slug)`.
- **Composite FKs carry the tenant**: child tables reference <!-- req:database-contracts-0025 -->
  `FOREIGN KEY (workspace_id, parent_id) REFERENCES nodes(workspace_id, id)`
  (backed by `UNIQUE(workspace_id, id)` on the parent). Referential
  checks bypass RLS, so a plain FK would let a row point at another
  workspace's parent; the composite FK makes that unrepresentable.
- Authorization is layered: app checks (membership role + node share <!-- req:database-contracts-0026 -->
  role, §3) are primary and produce good errors; RLS (§4) is the
  safety net. Neither alone is the contract.
- Per-workspace export and erasure are tested jobs from the start: <!-- req:database-contracts-0027 -->
  export = rows + blob manifest + search chunks for one
  `workspace_id`; erasure = hard delete across PG, blob store prefix
  and search, in that order reversed for safety (chunks, rows,
  blobs via refcount GC). Soft delete is never erasure.
- Whether the workspace concept is visible in the UI immediately or <!-- req:database-contracts-0028 -->
  stays an invisible personal workspace until sharing ships is
  decision D7; the schema is identical either way.

### 2.1 Existing tables, classified <!-- req:database-contracts-0029 -->

<!-- req:database-contracts-0030 -->

| Class | Tables | Contract |
|---|---|---|
| Workspace-owned, becomes node subtype (§3) | `diagrams`, `illustrator_documents`, `presentations`, `sheet_workbooks`, `blender_scenes`, `cad_designs`, `document_states`, `music_playlists`, `video_playlists` | `node_id` PK/FK replaces `id+user_id+name`; payload stays jsonb (§5) | <!-- req:database-contracts-0115 -->
| Workspace-owned, normalized | `music_tracks` (+podcasts/episodes/stations/history/queue), `video_library_items` (+bookmarks), `conversations`/`chat_messages` (AI chat, §11), `db_connections`, `ssh_hosts` | gain `workspace_id`; media rows link to a node when they appear in Explorer (§3) | <!-- req:database-contracts-0116 -->
| User-owned (identity follows the person across workspaces) | `user_settings`, `layouts` (gains optional `workspace_id`: layout per user per workspace), `browser_history/bookmarks/downloads/sessions`, `clipboard_items`, `keychain_vaults/items`, `user_active_host`, `music_social_profiles/follows/blocks` | keep `user_id`; RLS policy keys on `app.user_id` (§4) | <!-- req:database-contracts-0117 -->
| Social/public surfaces | `music_shares/share_likes/share_comments/reports` | keep `user_id`; share tokens hashed at rest (§3 shares), visibility enforced in app + policy | <!-- req:database-contracts-0118 -->
| Auth/system | `user`, `session`, `account`, `verification`, `github_connections` | Better Auth owns shape; app role access only through auth paths (§4) | <!-- req:database-contracts-0119 -->

`host_access` (machine-touch permission) stays a user property, <!-- req:database-contracts-0031 -->
orthogonal to workspace role: workspace `editor` never implies host
access, host access never implies workspace membership.

## 3. Nodes: one identity for everything in the desktop <!-- req:database-contracts-0032 -->

Class-table inheritance. Everything that appears in Explorer, the <!-- req:database-contracts-0033 -->
desktop, search, trash, sharing or comments is a node; subtype
tables hold domain detail 1:1. No polymorphic `(entity_type,
entity_id)` references anywhere — comments, shares, versions, tags
and search chunks FK to `nodes.id` with real integrity.

<!-- req:database-contracts-0034 -->

```sql
nodes(id uuid PK,                      -- UUIDv7
  workspace_id uuid NOT NULL FK->workspaces,
  parent_id uuid,                      -- adjacency list; NULL = workspace root
  kind text NOT NULL,                  -- folder|document|sheet|slide|diagram|
                                       -- vector|image|video|music|cad|pcb|3d|
                                       -- file|repo|playlist|… (registry, D11)
  name text NOT NULL,
  owner_id text NOT NULL FK->user,
  version int NOT NULL DEFAULT 1,
  created_at, updated_at, deleted_at,  -- deleted_at = trash (§3.1)
  UNIQUE (workspace_id, id),
  FK (workspace_id, parent_id) REFERENCES nodes(workspace_id, id)
    ON DELETE CASCADE)
  UNIQUE INDEX (workspace_id, parent_id, lower(name))
    WHERE deleted_at IS NULL          -- sibling names, live rows only
  INDEX (workspace_id, parent_id, updated_at DESC) WHERE deleted_at IS NULL
  INDEX (workspace_id, updated_at DESC) WHERE deleted_at IS NULL
  INDEX (workspace_id, deleted_at) WHERE deleted_at IS NOT NULL  -- trash view
```

- `nodes` stays narrow: no JSONB payload columns on it. Subtype <!-- req:database-contracts-0035 -->
  detail lives in subtype tables, each `node_id uuid PK FK->nodes
  ON DELETE CASCADE` plus `workspace_id` (composite FK
  `(workspace_id, node_id)`) so RLS and tenant FKs work without a
  join. First subtypes: `documents(plaintext text, word_count int)`,
  `sheets`, `slides`, `diagrams`, `vector_docs`, `cad_projects
  (units, scene_version)`, `media_assets(media_kind, duration_ms,
  width, height, codec, …)`, `git_repos(storage_path,
  default_branch)` + `git_refs(repo_node_id, name, oid)`.
- Tree: adjacency list + recursive CTE (`CYCLE` clause guards); <!-- req:database-contracts-0036 -->
  moves validate "not into own subtree" in the same transaction.
  `ltree`/closure table only if subtree rendering measures hot.
  Filename case semantics: sibling uniqueness on `lower(name)`
  (decision D5; proposed default case-insensitive, display case
  preserved).
- Root: each workspace has one root folder node (`parent_id NULL`, <!-- req:database-contracts-0037 -->
  kind `folder`, name `''`), created with the workspace; desktop
  icons and Explorer start there. Host filesystem paths (Explorer
  over SSH/local) stay a separate surface — a host file becomes a
  node when imported/shared/indexed, with `file_versions` (§10)
  holding its bytes.
- Git objects stay git objects: bare repos on disk (later object <!-- req:database-contracts-0038 -->
  store packs), Postgres holds `git_repos`/`git_refs` metadata and
  permissions only.
- Writer switch-over: the document/sheet/slide/diagram/vector/CAD/3D <!-- req:database-contracts-0039 -->
  create, save and delete procedures maintain their `nodes` row in
  the same request (`packages/server/src/nodes-writer.ts`,
  deterministic `legacyNodeId` identity, upsert bumps `version`,
  delete removes the row); the maintenance backfill
  (`nodes-backfill.ts`) reconciles rows from other paths (imports,
  restores, recovery/version rows).

### 3.1 Trash, versions, shares <!-- req:database-contracts-0040 -->

- Trash = `nodes.deleted_at` (+ `deleted_by`). Trashing a folder <!-- req:database-contracts-0041 -->
  trashes the subtree in one recursive update; restore reverses it
  and surfaces sibling-name conflicts as a typed error (name may
  have been reused). Purge job hard-deletes after the retention
  window (D6, proposed 30 days): cascade children/subtypes, search
  chunks, doc updates; blobs fall to refcount GC (§10). Every hot
  query repeats `deleted_at IS NULL` so partial indexes apply; a
  `live_nodes` view (`security_invoker=true`) is available for
  read paths.
- User-facing version history is a product feature, separate from <!-- req:database-contracts-0042 -->
  audit (§8): `node_versions(id uuid, node_id, workspace_id,
  version_no int, label text, snapshot jsonb|blob_sha, created_by,
  created_at, UNIQUE(node_id, version_no))` for jsonb-payload
  subtypes and `file_versions` (§10) for byte payloads. Named
  versions keep forever; autosave versions throttle (at most one
  per N minutes per node) and prune rolling. Restore writes a new
  version; history is never rewritten.
- Sharing: <!-- req:database-contracts-0043 -->
  ```sql
  node_shares(id uuid PK, node_id, workspace_id,  -- node's workspace
    subject_user_id text FK, subject_workspace_id uuid FK,
    link_token_hash text,                          -- SHA-256, shown once
    role text CHECK (role IN ('viewer','commenter','editor')),
    expires_at timestamptz, created_by text, created_at,
    CHECK (num_nonnulls(subject_user_id, subject_workspace_id,
                        link_token_hash) = 1))
  ```
  Effective role = max(workspace role, nearest ancestor share,
  direct share), resolved by recursive CTE walking ancestors;
  materialized `node_acl` projection only if measured hot, cached
  with version/TTL and never across the workspace boundary.
  Link shares are decision D4 (proposed: ship user/workspace shares
  first, link shares behind the same table when approved).


## 4. RLS: defense-in-depth with a fail-closed context <!-- req:database-contracts-0044 -->

Two database roles, created by the bootstrap migration (§7) and by <!-- req:database-contracts-0045 -->
`.dev/ops/ensure-stack.sh` on a fresh embedded cluster:

- `dockflow_migrator` — owns tables, `BYPASSRLS`, used by migrations, <!-- req:database-contracts-0046 -->
  backfills and audited maintenance jobs only.
  `MIGRATOR_DATABASE_URL`.
- `dockflow_app` — `LOGIN NOSUPERUSER NOBYPASSRLS`, non-owner, the <!-- req:database-contracts-0047 -->
  only role the server connects as. `DATABASE_URL`.

Every tenant table: `ENABLE` + `FORCE ROW LEVEL SECURITY` (owners <!-- req:database-contracts-0048 -->
bypass without FORCE; superusers/BYPASSRLS always bypass, which is
why the app role is neither). One policy shape everywhere:

<!-- req:database-contracts-0049 -->

```sql
CREATE POLICY tenant_isolation ON nodes
  USING      (workspace_id = (SELECT nullif(current_setting('app.workspace_id', true), '')::uuid))
  WITH CHECK (workspace_id = (SELECT nullif(current_setting('app.workspace_id', true), '')::uuid));
```

- The `(SELECT …)` wrapper evaluates the setting once per statement <!-- req:database-contracts-0050 -->
  (initplan), not per row. Unset context → `NULL` → zero rows:
  fail closed. Context values come from the verified session only,
  never from client headers/body.
- Request path: every procedure touching tenant data runs inside <!-- req:database-contracts-0051 -->
  `withWorkspace(db, { userId, workspaceId }, fn)` (`packages/client/src/db/
  with-workspace.ts`), which opens a transaction and runs
  `SELECT set_config('app.workspace_id', $1, true),
          set_config('app.user_id', $2, true)` first. `SET LOCAL`
  semantics keep this safe under PgBouncer transaction pooling
  later; plain `SET` is banned in app code (leaks across pooled
  clients). Background jobs set context per workspace; cross-
  workspace maintenance uses the migrator role and writes audit.
- User-owned tables (§2.1) get the twin policy on <!-- req:database-contracts-0052 -->
  `user_id = (SELECT nullif(current_setting('app.user_id', true), ''))`.
  Auth tables (`user/session/account/verification`) get policies
  that allow the auth paths only: session lookup by token hash runs
  through a narrow `SECURITY DEFINER` function in a private schema
  (audited, minimal), everything else keys on `app.user_id`.
- Cross-workspace node shares (§3.1): RLS keeps enforcing the <!-- req:database-contracts-0053 -->
  workspace boundary; a share grant is checked in app code first,
  then the request proceeds with `app.workspace_id` set to the
  node's workspace and the share role enforced by app checks +
  audit. Policies stay single-predicate and fast; the share path is
  narrow, explicit and tested.
- Views use `security_invoker=true`. Drizzle 0.45 models policies <!-- req:database-contracts-0054 -->
  partially; the contract is custom SQL migrations for policies
  (§7) with the policy text reviewed like code — exact
  `pgTable.withRLS`/`pgPolicy` API names are re-verified against the
  installed version in slice DB-3 before any reliance on them.
- **CI isolation suite** (slice DB-3, runs forever): two workspaces, <!-- req:database-contracts-0055 -->
  attempt cross-workspace read/write/join/update/delete, unset-
  context, app-role-vs-owner, share-path access, FK-to-other-tenant
  insert (composite FK rejects). RLS without this suite is a hope.
  Enforcement switch (2026-12-29): `DATABASE_RLS_ENFORCEMENT`
  `warn` (default, serve + log bypass reasons) / `enforce` (refuse
  startup unless the app pool is provably the non-owner
  NOBYPASSRLS app role with FORCE workspace RLS) / `off` (explicit
  opt-out); migration `0013` and `db:push` apply the conditional
  role/grant/default-privilege/panel-membership/FORCE DDL
  (`packages/server/src/db/rls-enforcement-sql.ts`, notice-on-skip
  without privilege), and `bun run db:roles -- --apply --write-env`
  is the host provisioning action (passwords into `.env` only,
  ownership to the migrator, cross-tenant probe before the `.env`
  rewrite, `--rollback` restores). Ownership transfer runs under
  the `workspaces_owner_transfer` policy. Flipping the live host
  is that host action; until then `warn` keeps it serving.
  Landed for the workspace tables as
  `.dev/scripts/workspace-rls-smoke.ts` (verify build shard, real
  Postgres, fresh non-owner NOBYPASSRLS role): membership inside
  policies is answered by the SECURITY DEFINER helper
  `dockflow_private.has_workspace_role` (`packages/server/src/db/rls-helpers.ts`,
  migration `0009_workspace_rls_helpers`), because a policy subquery
  on `workspace_members` recurses infinitely; invite acceptance
  exposes exactly the presented token hash via the
  `app.invite_token_hash` GUC. Composite-FK cases arrive with
  `workspace_id` on tenant tables.

## 5. JSONB contract <!-- req:database-contracts-0056 -->

Columns for anything filtered, joined, sorted or constrained; JSONB <!-- req:database-contracts-0057 -->
for sparse, evolving, app-owned payloads. Always `jsonb`, never
`json`.

- Every evolving payload carries `schema_version int` (column beside <!-- req:database-contracts-0058 -->
  the payload, or `v` field inside where the payload is the row's
  whole point, e.g. layouts) and is Zod-validated on write and on
  read; old versions migrate on read, and the migrated form is what
  the next save persists. The read contract is
  `packages/client/src/db/schema-version.ts`
  (`CURRENT_PAYLOAD_SCHEMA_VERSION`, `readVersionedObjectPayload`
  step migrators, newer-build payloads refused on read and on
  overwrite), wired for `user_settings`/`layouts` reads, saves and
  backup restore; writers stamp the current version explicitly. Size cap per payload:
  `CHECK (pg_column_size(data) < $cap)` with the cap named in the
  payload registry below.
- Hot fields promote to real columns (or generated columns <!-- req:database-contracts-0059 -->
  extracting from JSONB) the moment a query filters/sorts on them —
  music analysis already follows this (`loudness_lufs` etc. as
  columns, full result in `analysis` jsonb) and is the template.
- Indexing: `GIN (data jsonb_path_ops)` only for a named containment <!-- req:database-contracts-0060 -->
  query; expression btree `((data->>'status'))` for one hot key
  (also gives the planner statistics). Every JSONB index names its
  query in the migration comment; `EXPLAIN ANALYZE` evidence in the
  PR. Mismatched operator class seq-scans silently — the CI
  JSONB-inside test (§12) queries `->>`/`@>` inside stored payloads
  on every run. (The known drizzle-orm 0.45 double-encode gotcha is
  specific to the prepared `Bun.sql` driver; Dockflow uses
  `node-postgres`, and the inside-query test keeps it that way if
  the driver ever changes.)
- Anything MCP/API clients query by field promotes to columns or a <!-- req:database-contracts-0061 -->
  projection table (§9 search chunks, sheet cells) — JSONB is not
  an API query surface.

Payload registry (owner = the panel/app contract that versions it): <!-- req:database-contracts-0062 -->

<!-- req:database-contracts-0063 -->

| Payload | Table.column | Versioning |
|---|---|---|
| Dockview layout | `layouts.data` | `v` inside; per user+workspace (§2.1) | <!-- req:database-contracts-0120 -->
| Settings values | `user_settings.data` | settings.json schema version | <!-- req:database-contracts-0121 -->
| Document editor state | `document_states.content/settings` → `documents` subtype | Tiptap JSON + page setup/comments | <!-- req:database-contracts-0122 -->
| Sheet workbook | `sheet_workbooks.workbook` → `sheets` | SheetWorkbook snapshot; cells projection §11 | <!-- req:database-contracts-0123 -->
| Slide deck | `presentations.deck` → `slides` | SlideDeck model | <!-- req:database-contracts-0124 -->
| Vector scene | `illustrator_documents.document` | illustrator-editor §2 scene model | <!-- req:database-contracts-0125 -->
| 3D scene | `blender_scenes.document` | blender-editor §2 scene document | <!-- req:database-contracts-0126 -->
| CAD feature program | `cad_designs.document` | fusion360-editor program; geometry derived, never stored | <!-- req:database-contracts-0127 -->
| Diagram code | `diagrams.code` (text) | Mermaid source, stays text | <!-- req:database-contracts-0128 -->
| Chat message parts | `chat_messages.parts` | AI SDK UIMessage parts | <!-- req:database-contracts-0129 -->
| Music extensions | `music_tracks.extended_metadata/file_metadata/analysis/external_refs`, `music_playlists.track_ids/rules/details`, `music_queue.items` | normalize-on-read repair functions stay the migration path | <!-- req:database-contracts-0130 -->
| Video tags/rules | `video_library_items.tags`, `video_playlists.item_ids/smart_rules` | id arrays become join tables when playlists become nodes (§13 DB-6) | <!-- req:database-contracts-0131 -->
| Browser session | `browser_sessions.tabs` | private tabs excluded by construction | <!-- req:database-contracts-0132 -->
| Keychain | `keychain_vaults.kdf_params`, `keychain_items.urls/tags` | ciphertext columns stay text; metadata jsonb only | <!-- req:database-contracts-0133 -->

Playlist `track_ids`/`item_ids` jsonb arrays are the known <!-- req:database-contracts-0064 -->
transitional shape: they become ordered join tables
(`playlist_items(playlist_node_id, item_node_id|track_id, position
text)` with fractional-index order keys) in the media slice, so
membership has FKs and reordering is one row update.

## 6. CRUD + selective logs (no global event sourcing) <!-- req:database-contracts-0065 -->

Current-state tables for nodes, settings, layouts, memberships, <!-- req:database-contracts-0066 -->
media metadata, conversations. Append-only logs only where history
is the product: `doc_updates` (collaboration ops, §11), `messages`
(human chat, §11), `audit_events` + `outbox_events` (§8),
`node_versions`/`file_versions` snapshots (§3.1/§10), git's own DAG.
Projections (search chunks, plaintext, sheet cells, unread counts,
`last_message_at`) are rebuildable from source of truth by a job;
a projection that cannot be rebuilt is a second source of truth
and does not ship.

## 7. Migrations contract <!-- req:database-contracts-0067 -->

- `drizzle-kit generate` → review SQL → commit → `drizzle-kit <!-- req:database-contracts-0068 -->
  migrate`. `db:push` leaves the script list once the baseline
  lands (kept only as a local scratch tool against a throwaway
  cluster, never the live one). Applied migrations are never
  deleted or reordered. Renames are hand-written (`strict` prompting
  on; drop+add detection is data loss).
- **Baseline first (slice DB-1):** generate the initial migration <!-- req:database-contracts-0069 -->
  from the current schema, verify it reproduces the live embedded
  cluster schema (`pg_dump --schema-only` diff empty), record it as
  applied on the live cluster without executing DDL, and make
  `.dev/ops/ensure-stack.sh` run `migrate` on boot. From then on the
  live cluster and a fresh cluster converge by the same path.
- Custom SQL migrations (`generate --custom`) for: roles, RLS <!-- req:database-contracts-0070 -->
  policies, triggers (`updated_at`), extensions, partial/expression
  indexes Drizzle cannot express, `CREATE INDEX CONCURRENTLY`
  (own migration, outside a transaction; failed builds leave invalid
  indexes to drop in the same change).
- Expand–contract for breaking changes: expand (nullable columns, <!-- req:database-contracts-0071 -->
  new tables, `NOT VALID` constraints, concurrent indexes) →
  dual-write + batched backfill → contract (drop old) only when no
  running version reads it. Every migration stays backward-
  compatible with the previous app version. `SET lock_timeout` in
  every migration; a queued `ACCESS EXCLUSIVE` blocks everything
  behind it. `NOT VALID` + `VALIDATE CONSTRAINT` for FK/CHECK on
  hot tables; validated CHECK trick for `SET NOT NULL`.
- Migrator takes a session advisory lock (Drizzle's migrator takes <!-- req:database-contracts-0072 -->
  none) so concurrent deploys serialize. Data migrations run as
  `dockflow_migrator` with `SET row_security = off` so accidental
  RLS filtering errors instead of silently updating zero rows.
  Seed/reference data ships separate from schema migrations.
  Wired: `bun run db:migrate` (`.dev/scripts/db-migrate.ts`) holds
  the advisory lock and passes `lock_timeout=5000` +
  `row_security=off` to the drizzle-kit session via PGOPTIONS;
  `bun run db:check-migrations`
  (`.dev/scripts/db-migration-safety.ts`) gates contract-phase
  hazards (drop/rename/set-not-null/type change) behind a
  `-- contract:` justification marker in the migration file from
  `0014` on. A push-converged database adopts the journal with
  `bun run db:migrate -- --record-applied-through <tag>`: it
  verifies every table the recorded migrations create already
  exists, then writes journal rows without executing DDL.
- CI: migrations apply from empty and from the previous release <!-- req:database-contracts-0073 -->
  snapshot (§12); both are merge gates for schema changes.

## 8. Outbox, jobs, audit, idempotency <!-- req:database-contracts-0074 -->

<!-- req:database-contracts-0075 -->

```sql
outbox_events(id bigint identity PK, workspace_id uuid, topic text,
  entity_type text, entity_id uuid, payload jsonb NOT NULL,
  created_at, delivered_at, attempts int NOT NULL DEFAULT 0)
  INDEX (id) WHERE delivered_at IS NULL
jobs(id bigint identity PK, kind text, workspace_id uuid,
  payload jsonb, status text CHECK (status IN
    ('pending','running','done','failed')),
  run_at timestamptz, attempts int, locked_at, dedupe_key text UNIQUE)
  INDEX (run_at) WHERE status='pending'
audit_events(id bigint identity PK, workspace_id uuid,
  actor_type text CHECK (actor_type IN ('user','token','system')),
  actor_id text, action text, entity_type text, entity_id text,
  metadata jsonb, request_id text, created_at)
  INDEX (workspace_id, created_at DESC)
  INDEX (entity_type, entity_id, created_at DESC)
idempotency_keys(workspace_id uuid FK, actor_id text, key text,
  request_hash text, response jsonb, expires_at,
  PRIMARY KEY (workspace_id, actor_id, key))
api_tokens(id uuid PK, user_id text FK, workspace_id uuid FK,
  name text, token_hash text UNIQUE, prefix text, scopes text[],
  expires_at, revoked_at, last_used_at, created_at)
```

- Business write + outbox row commit in one transaction; rollback <!-- req:database-contracts-0076 -->
  leaves no event (CI-tested). Relay claims with `FOR UPDATE SKIP
  LOCKED`, publishes to in-process subscribers / WebSocket fan-out,
  marks delivered; consumers dedupe on event id (at-least-once).
  `NOTIFY` is only a wake-up poke (payload = event id, far under
  the 8,000-byte limit) on a dedicated direct connection — never
  through a transaction-mode pooler, which drops LISTEN silently.
  Reconnecting clients catch up by cursor (`outbox id` / per-
  conversation `seq`), so a missed NOTIFY loses nothing.
- Topic registry (versioned payloads, `v` field): `node.created/ <!-- req:database-contracts-0077 -->
  updated/moved/trashed/restored/purged`, `node.version.created`,
  `share.granted/revoked`, `workspace.member.changed`,
  `settings.changed`, `layout.changed`, `blob.uploaded`,
  `media.derivative.ready`, `search.reindex` (internal),
  `chat.message.created`, `doc.updated` (coarse; CRDT ops flow on
  their own channel, §11). New topics register here in the same
  change that emits them.
- Jobs are the same machinery pointed at work: idempotent handlers <!-- req:database-contracts-0078 -->
  keyed by `dedupe_key` (e.g. `(source_sha, derivative_kind,
  recipe_version)`), exponential backoff via `run_at`, dead-letter
  = `status='failed'` + audit + Settings surface. No external
  broker/Redis until measured need (§12 scaling ladder).
- Audit: security-relevant actions (share grants, token mint/revoke, <!-- req:database-contracts-0079 -->
  host-access grants, erasure, MCP writes) write `audit_events` in
  the same transaction as the change — audit failure rolls the
  change back. Diffs are app-built JSON with secrets/PII redacted
  (keychain payloads, tokens, passwords never enter metadata).
  Retention is decision D10 (proposed: 1 year hot, then monthly
  partition drop when partitioning arrives).
- Idempotency: MCP/API mutations and upload completion accept an <!-- req:database-contracts-0080 -->
  idempotency key (`_idempotencyKey` tool argument /
  `Idempotency-Key` tRPC header, claimed generically in
  `mcp/call-tool.ts` + `procedure.ts`, executor
  `packages/server/src/idempotency.ts`); `(workspace_id, actor_id,
  key)` uniqueness (actor = account; both surfaces resolve the
  actor's personal workspace until an active-workspace context
  exists, so the same key in another workspace is an independent
  claim) + `request_hash` over procedure path + canonical
  input, mismatch = typed conflict, identical replay returns the
  stored response without re-executing, in-flight duplicates refuse,
  failed executions release the claim, secret-bearing responses are
  never stored, window `DOCKFLOW_IDEMPOTENCY_TTL_HOURS` (default
  24 h) with the maintenance expiry sweep. API tokens store SHA-256 hash + display
  prefix only, are workspace-bound, scoped (`read`/`write`/`delete`
  separate), expire, soft-revoke (audit survives), never exceed
  their user's permissions, die with membership, and are minted/
  revoked only from interactive sessions. Every token write audits
  with `actor_type='token'`.

## 9. Search: Postgres FTS + trigram first, vectors by decision <!-- req:database-contracts-0081 -->

One rebuildable projection table; extractors per node kind run as <!-- req:database-contracts-0082 -->
outbox-driven jobs on snapshot/version events.

<!-- req:database-contracts-0083 -->

```sql
search_chunks(id bigint identity PK, workspace_id uuid NOT NULL,
  node_id uuid NOT NULL, chunk_no int NOT NULL,
  title text, body text,
  fts tsvector GENERATED ALWAYS AS
    (setweight(to_tsvector('simple', coalesce(title,'')), 'A') ||
     setweight(to_tsvector('simple', coalesce(body,'')), 'B')) STORED,
  embedding vector(N), embedding_model text,   -- §9.1, by decision
  updated_at, UNIQUE (node_id, chunk_no),
  FK (workspace_id, node_id) REFERENCES nodes(workspace_id, id)
    ON DELETE CASCADE)
  GIN (fts);  INDEX (workspace_id, node_id)
-- plus pg_trgm GIN on nodes(lower(name)) for quick-open fuzzy match
```

- Language config: `'simple'` default (filenames, code, mixed <!-- req:database-contracts-0084 -->
  EN/CS/SK content; stemming is wrong for identifiers), per-workspace
  language config is a later setting, not a schema change.
- Permissions filter inside the query (workspace + ACL), never <!-- req:database-contracts-0085 -->
  post-filter a top-k (leaks counts/snippets). Trashed/purged nodes
  delete chunks in the same job that trashes/purges. Chunk rebuild
  from source of truth is a single job (`search.reindex` per node /
  per workspace) and is exercised in CI.
- Extractors: document plaintext, sheet cell text, slide text, <!-- req:database-contracts-0086 -->
  diagram code, media title/artist/album, CAD/PCB/3D names +
  metadata, file text where extractable server-side. Extractor
  registry lives beside the node-kind registry; a kind without an
  extractor is still findable by name (trigram arm).
- §9.1 Vectors: `pgvector` + HNSW (`vector_cosine_ops`) + Reciprocal <!-- req:database-contracts-0087 -->
  Rank Fusion with the FTS arm is the designed shape; whether it
  ships in the first search slice depends on extension availability
  in the embedded cluster and an embedding provider pick — decision
  D2 (dependency discussion with the maintainer first, per standing rule).
  `embedding_model` is stored per row; changing model = new column
  + backfill job. Filtered-HNSW recall uses pgvector ≥0.8 iterative <!-- req:database-contracts-0088 -->
  scans when it lands. <!-- req:database-contracts-0089 -->

## 10. Blobs: bytes outside Postgres, content-addressed <!-- req:database-contracts-0090 -->

Foundation landed 2026-12-28 (DB-8 slice 1): catalogue tables in <!-- req:database-contracts-0091 -->
`packages/client/src/db/blob-schema.ts` (`blobs` global by content, db-audit
`GLOBAL_TABLES`; `file_versions`/`media_derivatives` workspace-scoped,
node/workspace FKs follow DB-4/DB-2) and the local `BlobStore` in
`packages/server/src/blob-store.ts` (sha256 dedup, atomic put, digest-verified
get, quota gate, derived-refcount GC selection with 7-day grace).
Upload-flow wiring (`blobs.upload`/`versions`/`download` procedures +
`packages/server/src/blob-upload.ts`, membership-gated, quota-checked,
digest-verified, audited in the upload transaction) and the GC job
(hourly maintenance in `packages/server/src/db-maintenance.ts`, advisory-locked
against concurrent uploads) are wired and integration-tested
(`.dev/scripts/db-wiring-smoke.ts`). Music/video registration is wired
(migration `0017_blobs_register_media` adds nullable `blob_sha` FKs;
`packages/server/src/blob-register-media.ts` registers existing bytes
by hardlink into the store from maintenance before GC, GC counts
music/video references, and the music import writer catalogues its
bytes at import; `location`/`path` stay the read paths until the
contract step). The S3 implementation landed 2026-12-30 (`packages/server/src/s3-blob-store.ts`: SigV4 via node:crypto, env-selected by `resolveBlobStore`, presigned GET for export transfer past caps; requirements database.md §9).

<!-- req:database-contracts-0092 -->

```sql
blobs(sha256 text PK, size bigint NOT NULL, content_type text,
  storage_key text NOT NULL, created_at)
file_versions(id uuid PK, node_id, workspace_id, version_no int,
  blob_sha text FK->blobs, created_by text, created_at,
  UNIQUE (node_id, version_no))
media_derivatives(id uuid PK, node_id, workspace_id, kind text,
  blob_sha text FK->blobs, recipe_version int, metadata jsonb,
  UNIQUE (node_id, kind, recipe_version))
```

- `BlobStore` interface (`put/get/head/delete/presign?`) with two <!-- req:database-contracts-0093 -->
  implementations behind it: local filesystem (`data/blobs/aa/bb/
  <sha256>`, the embedded/dev default, generalizing today's
  `data/music/objects`) and S3-compatible object storage
  (`s3-blob-store.ts`, `DOCKFLOW_S3_*` env, partial config refuses;
  presigned URLs only exist in that implementation, browsers
  transfer directly, private bucket).
  Postgres rows never hold file bytes; the narrow exception is
  small CRDT snapshots (`bytea`, §11).
- Upload flow: reserve (quota check) → stream to store (multipart <!-- req:database-contracts-0094 -->
  when S3) → server verifies size + SHA-256 → insert `blobs` (dedup
  on conflict) + `file_versions` + outbox `blob.uploaded` in one
  transaction → jobs for scan/thumbnail/transcode/waveform/index.
  Incomplete uploads expire by lifecycle/GC.
- Refcount is derived (count of `file_versions` + <!-- req:database-contracts-0095 -->
  `media_derivatives` + `node_versions.snapshot` references), never
  a maintained counter. GC job deletes blobs with zero references
  after a grace period (proposed 7 days; dangling blob is cheap, a
  missing blob is broken — grace everywhere). Trash purge (§3.1)
  only removes references.
- Quota: `workspaces.storage_bytes` charges logical size per file <!-- req:database-contracts-0096 -->
  version (dedup savings are the platform's, not the user's —
  simplest explainable rule, decision D9), maintained in the upload
  transaction and reconciled by a nightly job.
- Existing bytes migrate by registration, not movement: music <!-- req:database-contracts-0097 -->
  objects and video files get `blobs` rows pointing at their
  current storage keys, then a background job re-homes them into
  the content-addressed layout; `music_tracks.location` /
  `video_library_items.path` become `blob_sha` references in the
  contract step.

## 11. Collaboration, chat, sheets (designed, sequenced later) <!-- req:database-contracts-0098 -->

- Collaborative editing (dependency pick D8, proposed Yjs): <!-- req:database-contracts-0099 -->
  `doc_snapshots(node_id PK, state bytea, upto_seq bigint,
  updated_at)` + `doc_updates(node_id, seq bigint identity, update
  bytea, actor_id, created_at, PK (node_id, seq))`. Append updates
  (debounced/coalesced), fold into snapshot after N updates/bytes/
  time, atomically replace snapshot and delete covered updates;
  load = snapshot + tail. Plaintext projection refreshes at
  snapshot time for search. Presence (cursors/selections) is
  ephemeral WebSocket state, throttled, never persisted. Editors of
  one document route to one server instance (sticky by node_id)
  until a pub/sub need is measured.
- Human chat is a separate domain from today's AI `conversations` <!-- req:database-contracts-0100 -->
  (decision D3; proposed separate tables, AI chat keeps its shape):
  `chat_conversations(id, workspace_id, kind direct|group, title,
  last_seq bigint, last_message_at)`,
  `chat_participants(conversation_id, user_id, role, last_read_seq,
  muted_at, PK (conversation_id, user_id))`,
  `chat_messages(id uuid, conversation_id, seq bigint, sender_id,
  client_id text, body text, reply_to_id, edited_at, deleted_at,
  created_at, UNIQUE (conversation_id, seq),
  UNIQUE (sender_id, client_id))`, index `(conversation_id, seq
  DESC)`. `seq` is assigned from the conversation counter inside
  the insert transaction (a global identity is assigned at insert,
  not commit, and can land below an advanced read cursor). Read
  state is the participant cursor, not per-message receipts.
  History pages by keyset cursor, never OFFSET. Attachments are
  blobs + node references.
- Sheets: workbook JSONB stays source of truth while single-writer; <!-- req:database-contracts-0101 -->
  when collaboration or MCP cell queries need it, sparse `cells
  (sheet_node_id, tab_id, row_key, col_key, input text, value
  jsonb, format jsonb, PK (sheet_node_id, tab_id, row_key,
  col_key))` becomes a rebuildable projection with stable row/col
  order keys (fractional indexing — same trick as playlist order,
  kanban, layer order). Formula input is truth; cached value is a
  cache.

## 12. Pooling, observability, backup, testing, scaling gates <!-- req:database-contracts-0102 -->

- Pooling: app `pg` Pool with small `max` per instance, explicit <!-- req:database-contracts-0103 -->
  `statement_timeout` + `idle_in_transaction_session_timeout` +
  acquire timeout; dedicated direct connections for the NOTIFY
  listener (1/instance), migrations and long jobs. PgBouncer
  transaction mode only when instance count × pool threatens the
  connection budget; `SET LOCAL` discipline (§4) already fits it.
- Observability from slice DB-1: `pg_stat_statements` enabled in <!-- req:database-contracts-0104 -->
  the embedded cluster config, `log_min_duration_statement` tail
  logging, `application_name` per service, `request_id` propagated
  into audit/outbox/logs. Standing metrics: connections vs max,
  pool waiters, long transactions, lock waits, dead tuples per hot
  table, unused indexes (`pg_stat_user_indexes`), outbox oldest-
  pending age, job depth/age, storage growth per workspace.
- Backup: PITR (base backup + WAL archiving) is the production <!-- req:database-contracts-0105 -->
  contract when Dockflow serves beyond the VM (PLAN DB PITR row); until
  then, scheduled `pg_dump` + blob-directory snapshot with a
  restore drill recorded in ops notes. Restore drills are scheduled
  work, not intentions; replication is never called backup.
- Testing: integration tests against real Postgres (the embedded <!-- req:database-contracts-0106 -->
  cluster binary in CI, exact extensions), never mocks. Required
  suites: migrations from empty + previous release (§7), RLS
  isolation (§4), constraint behaviour (partial-unique restore
  conflict, composite-FK tenant rejection, cascade shapes), JSONB-
  inside queries (§5), outbox atomicity (§8), version-conflict
  writes (§1), search permission filtering (§9), trash purge +
  blob GC (§3.1/§10), workspace export/erasure (§2). Hot paths
  (desktop load, folder list, chat history, search) assert query
  counts / `EXPLAIN` shape on seeded representative volume.
- Scaling ladder, each step only when measured: indexes/queries → <!-- req:database-contracts-0107 -->
  pooling → materialized reads → in-process cache (settings/
  layouts/permissions, workspace in every key, delete-on-write) →
  read replicas (search/export/reporting; read-your-writes stays on
  primary) → partition huge append tables by month (`audit_events`,
  `outbox_events`, `doc_updates`, `chat_messages`) → shard by
  `workspace_id` last. `workspace_id` + composite FKs from day one
  keep every later step possible. No Redis, no search cluster, no
  partitioning on day one.

## 13. Slices (each: one branch off dev, one PR, atomic commits) <!-- req:database-contracts-0108 -->

Order is dependency order; every slice updates this contract, the <!-- req:database-contracts-0109 -->
TODO table and AGENTS.md in the same change, and keeps the live
client green (expand–contract: old code runs against new schema at
every step).

<!-- req:database-contracts-0110 -->

| Slice | Scope | Acceptance |
|---|---|---|
| DB-1 Migrations baseline | `packages/server/src/db/migrations/` baseline from current schema; advisory-lock migrator; `ensure-stack` runs migrate; `pg_stat_statements`; auth timestamps → timestamptz; `updated_at` trigger; roles created (app still connects as today until DB-3) | Fresh cluster + live cluster converge; schema-only dump diff empty; CI migrate-from-empty | <!-- req:database-contracts-0134 -->
| DB-2 Workspaces | `workspaces`/`workspace_members`; personal workspace per user (hook + backfill); `workspace_id` added nullable → backfilled → `NOT NULL` on workspace-owned tables (§2.1); composite-FK uniques where parents exist | Every existing row owned by its user's personal workspace; counts reconcile; export/erasure job skeleton tested | <!-- req:database-contracts-0135 -->
| DB-3 RLS | `withWorkspace` helper; app connects as `dockflow_app`; policies on all tenant + user tables; auth-path definer function; CI isolation suite | Cross-workspace attempts fail in CI; unset context returns zero rows; live client unaffected | <!-- req:database-contracts-0136 -->
| DB-4 Nodes core | `nodes` + root folders; node registry (kinds/extractors); Explorer/desktop read nodes; trash/restore/purge; `node_versions` | Folder tree CRUD + trash lifecycle end-to-end; sibling-name + cycle guards tested | <!-- req:database-contracts-0137 -->
| DB-5 Subtype migration I | `diagrams`, `document_states`, `presentations`, `sheet_workbooks` become node subtypes (dual-write → read-switch → contract drop of `id/user_id/name`); `version` replaces `baseUpdatedAt` per procedure | Existing documents open unchanged; ids stable via node UUID mapping table during transition | <!-- req:database-contracts-0138 -->
| DB-6 Subtype migration II + media | `illustrator_documents`, `blender_scenes`, `cad_designs`; playlists → nodes + ordered join tables; music/video rows gain `workspace_id` + optional node link | Same as DB-5 per app; playlist order survives migration | <!-- req:database-contracts-0139 -->
| DB-7 Outbox/jobs/audit/idempotency | §8 tables + relay + NOTIFY poke; settings/layout/node events; realtime invalidation replaces polling where present; audit on share/token/host-access; idempotency on MCP mutations | Rollback leaves no event; reconnect catch-up by cursor; audit rows for security actions | <!-- req:database-contracts-0140 -->
| DB-8 Blobs | `blobs`/`file_versions`/`media_derivatives`; `BlobStore` local impl; upload flow + quota; register music/video bytes; GC job | Dedup verified; purge+GC reclaim; quota counter reconciles | <!-- req:database-contracts-0141 -->
| DB-9 Search | `search_chunks` + extractors + FTS/trigram; quick-open + global search read it; permission-filtered queries | Rebuild-from-scratch job reproduces index; trashed content unfindable; cross-workspace leakage test | <!-- req:database-contracts-0142 -->
| DB-10 Shares + tokens | `node_shares` (user/workspace subjects), effective-role resolution, `api_tokens` + scopes; MCP auth on tokens | Share grant/revoke audited; token cannot exceed user; revocation immediate | <!-- req:database-contracts-0143 -->
| DB-11 Collaboration logs | Yjs (D8) `doc_snapshots`/`doc_updates` for document first; presence channel; compaction job | Two-client edit convergence; load = snapshot+tail; plaintext projection feeds DB-9 | <!-- req:database-contracts-0144 -->
| DB-12 Human chat | §11 chat tables + seq/cursors + attachments via blobs | Per-conversation seq gapless under concurrency; unread counts from cursors | <!-- req:database-contracts-0145 -->

Deferred by design (measured need or decision): pgvector arm (D2), <!-- req:database-contracts-0111 -->
link shares (D4), S3 blob backend (D1), sheet cells projection,
partitioning, replicas, PgBouncer, Redis.

## 14. Decisions for the maintainer (proposed defaults let slices proceed) <!-- req:database-contracts-0112 -->

<!-- req:database-contracts-0113 -->

| # | Decision | Proposed default |
|---|---|---|
| D1 | Blob backend: local filesystem only, or S3-compatible (R2/MinIO/S3) and when | Local `BlobStore` first (DB-8); S3 impl when serving beyond the VM | <!-- req:database-contracts-0146 -->
| D2 | Vector search: pgvector + embedding provider (dependency + cost pick) | FTS+trigram in DB-9; vectors as a follow-up slice after provider pick | <!-- req:database-contracts-0147 -->
| D3 | Human chat vs AI `conversations` | Separate `chat_*` tables; AI chat unchanged | <!-- req:database-contracts-0148 -->
| D4 | Public link shares | User/workspace shares first (DB-10); link shares same table, later | <!-- req:database-contracts-0149 -->
| D5 | Sibling filename case sensitivity | Case-insensitive uniqueness, display case preserved | <!-- req:database-contracts-0150 -->
| D6 | Trash retention before purge | 30 days | <!-- req:database-contracts-0151 -->
| D7 | Workspace UI visibility | Invisible personal workspace until DB-10 sharing; switcher arrives with shares | <!-- req:database-contracts-0152 -->
| D8 | Collaboration CRDT dependency | Yjs, discussed before install per dependency rule | <!-- req:database-contracts-0153 -->
| D9 | Storage quota rule + limits | Logical bytes per version; limit unset (counted, not enforced) until product call | <!-- req:database-contracts-0154 -->
| D10 | Audit retention | 1 year hot | <!-- req:database-contracts-0155 -->
| D11 | `nodes.kind` extensibility | CHECK for built-in kinds + app registry for extension kinds | <!-- req:database-contracts-0156 -->

Dependency picks embedded above (Yjs, pgvector/embedding provider, <!-- req:database-contracts-0114 -->
S3 client if D1 goes that way) get the standing trade-off
discussion before anything is installed.
