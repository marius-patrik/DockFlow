# Database design contract

Status: governing contract; DB wiring is PLAN BACKLOG (rows 2-53)
after TODO clears. Binding summary:
`.agents/AGENTS.md` § Database design. This file is the
full contract every schema change builds against. Source: deep research
2026-12-27 (PostgreSQL + Drizzle + Bun/TypeScript for a multi-user
desktop-style app: documents, sheets, music, video, CAD, git, chat,
settings/layouts, files, realtime collaboration, MCP/API), cross-checked
against the current schema in `packages/client/src/db/`.

## Decisions

1. **One shared schema, workspace as tenant.** Every user gets a personal
   workspace; shared workspaces use the same code path. Schema-per-tenant
   and database-per-tenant stay reserved for a future regulated/large
   tenant exception, decided explicitly if it ever arises.
2. **One `nodes` identity table** for everything on the desktop/filesystem
   (folders, documents, sheets, media, CAD, repos, files), with 1:1
   subtype tables. Permissions, trash, search, comments, versions and
   sharing attach to `nodes.id` with real foreign keys.
3. **CRUD current state + selective append-only logs.** History tables
   exist where history is the product: CRDT doc updates, chat messages,
   audit, outbox, named versions. Everything else is current-state rows.
4. **Normalized columns + JSONB payloads**, split by use (below).
5. **UUIDv7** for user-visible/client-created entities, identity `bigint`
   for internal append-only tables.
6. **Bytes in object storage, metadata in Postgres.**
7. **Transactional outbox + `LISTEN/NOTIFY` wake-up** for realtime and
   cache invalidation; presence stays ephemeral.
8. **Drizzle `generate` + `migrate`** with expand–contract changes.
9. **Scale in measured steps**: indexes/queries → pooling → cache/read
   replicas → partition huge append tables → shard by workspace last.
   Partitioning, sharding, Redis and a search cluster each arrive with a
   measured need and a plan, in that order.

## Tenancy and authorization

- Every tenant-owned table: `workspace_id uuid NOT NULL` FK, leading
  composite indexes `(workspace_id, …)`, per-tenant uniques such as
  `UNIQUE(workspace_id, slug)`.
- Composite FKs carry the tenant:
  `FOREIGN KEY (workspace_id, parent_id) REFERENCES nodes(workspace_id, id)`
  (backed by `UNIQUE(workspace_id, id)`), because referential checks
  bypass RLS and a plain FK can reference another tenant's parent.
- App-level authorization is primary (workspace membership + node share
  role viewer/commenter/editor/owner, inherited down the folder tree,
  resolved by recursive CTE or a materialized `node_acl` projection when
  measured hot). RLS is the safety net under it:
  - `ENABLE` + `FORCE ROW LEVEL SECURITY` on tenant tables; no policy
    means default-deny.
  - Policy reads `(SELECT nullif(current_setting('app.workspace_id', true), '')::uuid)`
    so the setting evaluates once per statement; unset context sees zero
    rows (fail closed). Tenant id comes from the verified session only.
  - Context is set per transaction (`SET LOCAL` / `set_config(..., true)`)
    through one helper (`withWorkspace(db, workspaceId, fn)`), which is
    safe under PgBouncer transaction pooling.
  - Roles: migrator owns tables (runs migrations/backfills, `BYPASSRLS`);
    the app connects as a non-owner `NOSUPERUSER NOBYPASSRLS` role.
  - Views use `security_invoker=true`; `SECURITY DEFINER` functions live
    in a private schema, minimal and audited.
  - Cross-workspace shares go through a narrow app-authorized path that
    sets workspace context to the node's workspace after the share check,
    keeping RLS policies simple. Any richer policy gets its own tests.
- CI proves isolation: two tenants attempt cross-tenant read/write/join/
  update/delete, plus unset-context and owner-role cases.
- Per-workspace export and erasure are tested jobs from day one, covering
  Postgres rows, object-store prefixes and search chunks.

## Nodes and domain model

`nodes(id, workspace_id, parent_id, kind, name, owner_id, version,
created_at, updated_at, deleted_at)` stays narrow (no JSONB blobs);
indexes `(workspace_id, parent_id, name)` and
`(workspace_id, updated_at DESC)`, partial `WHERE deleted_at IS NULL` for
live queries. Subtypes (`documents`, `sheets`, `media_assets`,
`cad_projects`, `git_repos`, …) key on `node_id` PK/FK
`ON DELETE CASCADE`. Polymorphic `(entity_type, entity_id)` references
stay out of the schema: the database cannot enforce them. The one
sanctioned variant is exclusive arc for few-kind subjects
(`node_shares`: nullable FK per subject kind + `CHECK num_nonnulls(...) = 1`).

- Folders: adjacency list (`parent_id` self-FK) + recursive CTE, cycle
  guard in app and `CYCLE` clause in recursive queries, unique live
  sibling names via partial unique index on
  `(workspace_id, parent_id, lower(name)) WHERE deleted_at IS NULL`.
  `ltree`/closure tables arrive only with measured subtree-read pain.
- Sheets: sparse cells keyed by stable row/col keys (fractional indexing
  avoids renumbering on insert); formula input is truth, cached value is
  a cache. Collaborative sheets keep CRDT state as source of truth and
  `cells` as a rebuildable projection for search/export/MCP queries.
- Chat: `conversations` + `conversation_participants` (role,
  `last_read_seq` cursor, muted) + append-only `messages`. Message order
  is a per-conversation `seq` from a counter on the conversation row
  (a global identity is assigned at insert, not commit, so cursors can
  skip); `UNIQUE(conversation_id, seq)`, `UNIQUE(sender_id, client_id)`
  for idempotent sends, keyset pagination on `(conversation_id, seq DESC)`.
- Git: bare repos/packfiles on disk or object storage; Postgres holds
  `git_repos`/`git_refs` metadata and permissions. Git objects stay git
  objects.
- Settings/layouts: `user_settings(user_id, key, value jsonb, version)`,
  `workspace_settings`, `layouts(..., state jsonb, schema_version,
  version)` with optimistic concurrency on `version`.
- Search: one `search_chunks` projection (workspace, node, chunk, title,
  body, `embedding vector(N)` + `embedding_model`, generated weighted
  `tsvector`), GIN on FTS, HNSW on embedding, lexical+semantic fused by
  Reciprocal Rank Fusion in one query; `pg_trgm` GIN for filename/title
  fuzzy search. Permission filtering happens inside the query, and chunks
  rebuild via outbox/job and delete on trash/purge.

## Columns vs JSONB

Columns hold anything filtered, joined, sorted or constrained. JSONB
(always `jsonb`, never `json`) holds sparse, evolving, app-owned payloads:
settings, layouts, editor state, project timelines. Every evolving JSONB
payload carries `schema_version`, Zod validation on write/read,
migration-on-read for old versions and a size cap
(`CHECK (pg_column_size(data) < …)`). Hot JSONB keys get promoted to real
or generated columns; containment queries use
`GIN (data jsonb_path_ops)`, single hot keys an expression btree, verified
with `EXPLAIN ANALYZE`. Fields MCP/API clients query by live in columns
or a projection table.

Drizzle/Bun check: on drizzle-orm 0.45 with a prepared `Bun.sql` client,
`jsonb()` can double-encode (stores a JSON string; reads look fine until
SQL looks inside). An integration test that queries inside JSONB
(`->>`, `@>`, GIN, CHECK) guards the installed version combination.

## Identity, time, constraints, naming

- UUIDv7 primary keys for entities that are client-created, exposed in
  URLs/API/MCP, merged across nodes or created offline; generated in app
  code until the deployed Postgres provides `uuidv7()` natively.
  `bigint GENERATED ALWAYS AS IDENTITY` (never legacy `serial`) for
  internal append-only tables: audit, outbox, doc-update seq, jobs.
  Sequential ids stay out of URLs.
- Every instant is `timestamptz` (Drizzle
  `timestamp({ withTimezone: true, mode: 'date' })` explicitly; session
  `TimeZone='UTC'` for app/migrator roles). `created_at DEFAULT now()`;
  `updated_at` maintained by trigger so raw SQL and jobs stay truthful.
  Ordering uses seq/version, not timestamps. Future wall-clock intent
  ("09:00 Berlin") is `timestamp` + zone-name column.
- `NOT NULL` aggressively; `CHECK` for row-local rules; `UNIQUE` for
  natural keys and idempotency; `EXCLUDE` for overlapping ranges; FK
  `ON DELETE` chosen per relationship (CASCADE owned children, RESTRICT
  referenced catalog, SET NULL sparingly). Status/kind columns are
  `text` + `CHECK` (kinds grow with new app types; lookup tables when the
  set is user-editable). Money is integer minor units or `numeric`;
  `text` over `varchar(n)`; case-insensitive uniqueness via
  `lower(...)` expression index or `citext`. SQLSTATE + constraint name
  map to API errors.
- Naming: `snake_case` plural tables/columns, `_id` FKs, `_at`
  timestamps, `is_`/`has_` booleans. Schema files per domain under
  `packages/client/src/db/` (`identity`, `workspace`, `nodes`, `docs`, `chat`, `media`,
  `git`, `system`), re-exported from the index, relations next to tables.
  A few Postgres schemas (`app`, maybe `auth`/`system`) for privilege
  boundaries; tenant and domain sprawl stay in table names.
- Idempotency is a constraint: `idempotency_keys(actor_id, key,
  request_hash, response jsonb, expires_at)` PK `(actor_id, key)` for
  API/MCP mutations and upload completion. Editable resources carry
  `version int`; update `WHERE version = $expected`, conflict → 409/merge.

## Blobs, versions, audit, soft delete

- `blobs(sha256 PK, size, content_type, storage_key, created_at)`
  content-addressed for dedup; `file_versions(node_id, version_no,
  blob_sha, …)`; private bucket + short-lived presigned URLs so browsers
  transfer directly. Upload: presigned multipart → server verifies
  hash/size → insert version + outbox event (scan, thumbnail, transcode,
  waveform, index). Orphan GC after a grace period; lifecycle rules for
  trash expiry and incomplete multipart aborts. Per-workspace
  `storage_bytes` charges logical size per version, maintained
  transactionally or reconciled by job. Derivatives are blobs too
  (`media_derivatives`, idempotent jobs keyed by
  `(source_sha, kind, recipe_version)`). `bytea` is for small CRDT
  snapshots only.
- Audit, temporal history and event sourcing are three different tools.
  Dockflow uses: `audit_events` (actor type user/token/system, action,
  entity, redacted metadata diff, `request_id`) written in the same
  transaction as security-relevant changes; user-facing version history
  as snapshots (`doc_versions`/`file_versions`, named kept, autosaves
  throttled and pruned by explicit policy, restore creates a new
  version); CRDT update logs for collaborative docs.
- Soft delete (`deleted_at`) is the trash-bin feature on `nodes`, with
  partial uniques/indexes for live rows, restore-conflict errors surfaced
  in UX, and a purge job hard-deleting after the retention window
  (children, blob refcounts, search chunks, doc updates). Sessions,
  tokens, jobs, outbox and presence hard-delete. Workspace/account
  erasure is its own hard-delete pipeline.

## Collaboration and realtime

- CRDT (Yjs) state persists as snapshot + update log:
  `doc_snapshots(node_id PK, state bytea, upto_seq, updated_at)`,
  `doc_updates(node_id, seq, update bytea, actor_id, created_at)`.
  Updates append (debounced/coalesced); compaction folds them into the
  snapshot atomically after N updates/bytes/time; load is snapshot +
  tail. A plaintext/blocks projection updates at snapshot time for
  search. Presence (cursors/selections) rides its own throttled channel.
  Multi-instance editing routes a document's editors to one instance or
  pub/sub; Postgres remains the durable store.
- Outbox: business write + `outbox_events` row in one transaction; relay
  claims with `FOR UPDATE SKIP LOCKED`, publishes, marks delivered;
  consumers dedupe (at-least-once). `NOTIFY` is only a wake-up poke with
  ids in the payload (<8,000 bytes), on a dedicated direct connection
  (transaction-mode pooling drops `LISTEN`); reconnect catch-up runs by
  cursor/seq. Job queues use the same `SKIP LOCKED` pattern with a
  partial index on pending rows before any broker is considered.
- MCP/API tokens: SHA-256 hash + display prefix stored, scopes
  (read/write/delete separate), workspace binding, expiry, `last_used_at`,
  revocation timestamp; shown once; a token never exceeds its user's
  permissions and dies with membership; only interactive sessions mint or
  revoke tokens; every MCP write audits with `actor_type='token'`.
  Cursor pagination on every list endpoint; rate-limit counters live in
  Redis or unlogged tables, off the main tables.

## Migrations

`drizzle-kit generate` → review SQL → commit → `drizzle-kit migrate` is
the path for shared/production databases; `push` is local-dev only.
Applied migrations are never deleted, reordered or edited; renames are
hand-written (drop+add detection loses data); custom SQL migrations carry
RLS policies, triggers, extensions and concurrent indexes. The migrator
takes a session advisory lock. Breaking changes run expand–contract:
additive expand (nullable columns, new tables, `NOT VALID` constraints,
concurrent indexes) → dual-write + batched backfill → contract once no
running version uses the old shape. Every migration sets `lock_timeout`,
stays backward-compatible with the previous app release, and is tested
from empty and from the previous release snapshot. Seed/reference data
lives apart from schema migrations. Data migrations run as the
`BYPASSRLS` migrator with `SET row_security = off` so accidental policy
filtering errors instead of silently updating zero rows.

## Indexing, pooling, caching, partitioning

- Indexes are designed from a real query: equality columns first, then
  range/sort with matching direction; partial indexes for hot subsets
  (`WHERE deleted_at IS NULL`, `WHERE status='pending'`, outbox
  `WHERE delivered_at IS NULL`); `INCLUDE` covering for hot lists;
  expression indexes for `lower(email)`, JSONB hot keys, `date_trunc`.
  Every FK and every RLS policy column is indexed (`workspace_id`
  first). `pg_stat_user_indexes` audits drop unused indexes — each one
  taxes writes and cache.
- Pool small in app; PgBouncer transaction mode when instance count ×
  pool would exceed the Postgres budget (active server connections
  ≈ `2 × cores + 1`, typically 16–64 total). Transaction pooling means
  `SET LOCAL` only, no session state/temp tables/session advisory locks;
  dedicated direct connections serve the `LISTEN` listener, migrations
  and long jobs. `statement_timeout`,
  `idle_in_transaction_session_timeout` and pool acquire timeouts are
  set. Budget counts rolling-deploy overlap.
- Cache order: queries/indexes first, then cache-aside with
  delete-on-write, TTL backstop, versioned keys, single-flight on hot
  keys, workspace in every key, short TTL on authorization. Settings/
  layouts, permission resolution, open-desktop node metadata, feature
  flags and token lookups are the cache candidates; in-process LRU first,
  Redis when cross-instance presence/pubsub, rate limiting or shared hot
  cache is measured necessary.
- Partitioning is an operations tool (retention, vacuum, pruning) for
  append-only tables at tens of millions of rows: first candidates by
  `created_at` month are `audit_events`, `outbox_events`, `doc_updates`,
  `messages`, `search_chunks`, with pre-created partitions plus a
  default partition. Trigger criteria, all measured before acting: a
  candidate table passes ~50M rows or ~20 GB, its dominant queries
  filter on the partition key (`created_at` range or `workspace_id`),
  and vacuum/retention on the whole table measurably hurts (dead-tuple
  ratio or autovacuum lag in `db.observability`). Monthly range
  partitions are pre-created three months ahead by the maintenance job
  (pg_partman where available, otherwise the same cron that runs the
  outbox/idempotency sweeps); a default partition catches stragglers
  and its row count is an alert, never a silent sink. Hash partitioning
  by `workspace_id` is the shard-readiness rehearsal and only follows
  the workspace_id backfill.
- Write scaling order: batched/coalesced persistence for high-frequency
  appends (doc updates debounce into one insert per flush window),
  `COPY` for bulk import, unlogged staging tables for import/ETL
  scratch, and the `FOR UPDATE SKIP LOCKED` job queue (partial pending
  index) before any external broker. Shard-readiness invariants:
  `workspace_id` on every tenant row, composite tenant FKs
  `(workspace_id, parent_id)`, per-tenant uniques, and cross-workspace
  features kept narrow and explicit (shares resolve through one
  audited path), so a future shard-by-workspace split is a routing
  change, not a schema rewrite.
- Rebuildable projections and their rebuild paths: `search_chunks`
  (re-chunk canonical rows via the outbox/job path; deleted on
  trash/purge), document plaintext/word count (re-extract at snapshot
  time), sheet cells (re-project from the workbook snapshot), unread
  counts and `last_message_at` (recompute from `chat_messages` seq).
  Every projection is derived data: dropping and rebuilding it loses
  nothing canonical, and the rebuild runs per workspace so it never
  crosses a tenant boundary.

## Backup, observability, testing

- Production backup is physical base backups + continuous WAL archiving
  (PITR), with a written RPO/RTO/retention promise, off-site immutable
  copy, archiving-failure monitoring and scheduled restore drills to an
  isolated host with acceptance queries; last successful restore date is
  recorded. `pg_dump` serves logical/per-tenant export. Blob storage gets
  versioning + lifecycle + replication, with grace periods so DB and
  blobs recover to a consistent-enough point (dangling blob is GC-able,
  missing blob is broken). Replication is availability, backup is
  recovery; both exist.
- `pg_stat_statements` enabled from day one, `log_min_duration_statement`
  for tail latency, sampled `auto_explain`; rank by total exec time.
  Metrics/alerts: connections vs max, pool waiters, long transactions,
  lock waits, autovacuum lag, index usage/bloat, replication lag, WAL
  archive failures, outbox oldest-pending age, job queue depth/age,
  storage growth per workspace, cache hit ratio. `application_name` per
  service; `request_id` propagates into audit/outbox/logs; slow-query
  logs stay free of secrets/PII.
- Integration tests run against real Postgres (production image with
  extensions; PGlite for the fast inner loop). Required suites:
  migrations from empty + previous release, RLS cross-tenant, constraint
  behavior (partial-unique restore conflict, FK cascade), JSONB-inside
  queries, outbox atomicity (rollback → no event), concurrent
  edit/version conflict, search permission filtering, soft-delete purge,
  restore drill. Hot paths (desktop load, folder list, chat history,
  search) assert `EXPLAIN` plans/query counts at representative volume.

## Current state and migration path

Today (`packages/client/src/db/`): Better Auth tables plus per-user tables keyed by
`user_id` text, several `serial` ids, document-shaped JSONB payloads
(layouts, settings, diagrams, sheets, presentations, scenes), no
workspace, no `nodes`, no RLS. That shape serves the single-user dev
phase; this contract binds what comes next:

- New tables follow this contract immediately (workspace-scoped where
  tenant-owned, UUIDv7/identity ids, `timestamptz`, constraints, FK
  indexes, `schema_version` on JSONB payloads).
- Existing tables migrate when touched or in a planned slice, via
  expand–contract — personal-workspace backfill first, then
  `workspace_id` + composite FKs, then RLS + roles, then `nodes`
  identity for desktop objects. Feature slices keep shipping during the
  migration; a big-bang rewrite is not a prerequisite for any feature.
- Open decisions for the maintainer when the migration slice starts: object
  storage choice (S3/R2/MinIO/self-hosted), managed vs self-hosted
  Postgres in production (pooling/backup/extension availability:
  pgvector, pg_trgm, ltree), expected scale, offline/local-first depth,
  audit retention and erasure requirements. Dependency choices follow
  the discuss-first rule.

## Schema sketch

```text
identity   users(id uuidv7 PK, email citext unique, display_name, avatar_blob, …)
           sessions(id, user_id FK, token_hash unique, expires_at)  -- hard delete
           api_tokens(id, user_id, workspace_id, name, token_hash unique, prefix,
                      scopes text[], expires_at, revoked_at, last_used_at)
workspace  workspaces(id, kind personal|shared, name, slug, owner_id, storage_bytes, …)
           workspace_members(workspace_id, user_id, role, PK(workspace_id, user_id))
nodes      nodes(id uuidv7 PK, workspace_id, parent_id, kind text CHECK, name, owner_id,
                 version, created_at, updated_at, deleted_at, UNIQUE(workspace_id, id),
                 FK(workspace_id, parent_id) -> nodes(workspace_id, id))
           node_shares(id, node_id, workspace_id, subject_user_id|subject_workspace_id|
                       link_token_hash, role, expires_at, created_by)  -- exclusive arc
subtypes   documents(node_id PK FK, plaintext, word_count)
           sheets(node_id PK FK) / sheet_tabs / cells(sheet_id, tab_id, row_key, col_key, …)
           media_assets(node_id PK FK, …) / media_derivatives(id, node_id, kind, blob_sha, …)
           cad_projects(node_id PK FK, units, scene_version)
           git_repos(node_id PK FK, storage_path, default_branch) / git_refs(repo, name, oid)
collab     doc_snapshots(node_id PK, state bytea, upto_seq, updated_at)
           doc_updates(node_id, seq identity, update bytea, actor_id, created_at)
           doc_versions(id, node_id, name, snapshot, created_by, created_at)
files      blobs(sha256 PK, size, content_type, storage_key, created_at)
           file_versions(id, node_id, version_no, blob_sha FK, created_by, created_at)
chat       conversations(id, workspace_id, kind, title, last_seq, last_message_at, …)
           conversation_participants(conversation_id, user_id, role, last_read_seq, muted_at)
           messages(id uuidv7, conversation_id, seq, sender_id, client_id, body, …,
                    UNIQUE(conversation_id, seq), UNIQUE(sender_id, client_id))
settings   user_settings(user_id, key, value jsonb, version, updated_at, PK(user_id, key))
           layouts(id, user_id, workspace_id, name, state jsonb, schema_version, version, …)
search     search_chunks(id identity, workspace_id, node_id, chunk_no, title, body,
                         embedding vector(N), embedding_model, fts tsvector GENERATED STORED)
system     audit_events(id identity, workspace_id, actor_type, actor_id, action,
                          entity_type, entity_id, metadata jsonb, request_id, created_at)
           outbox_events(id identity, workspace_id, topic, payload jsonb, created_at,
                         delivered_at, attempts)  -- partial index WHERE delivered_at IS NULL
           jobs(id identity, kind, payload jsonb, status, run_at, attempts, dedupe_key unique)
           idempotency_keys(actor_id, key, request_hash, response jsonb, expires_at)
```

All tenant tables carry `workspace_id` + RLS policy; all instants
`timestamptz`; editable rows carry `version`.
# Database design — research integration plan
Source: deep research 2026-12-27/28 (23 sections, index-only confidence;
exact Drizzle/Bun API names to re-check against installed versions —
drizzle-orm 0.45.4, pg 8.23). This doc is the contract: audit of the
current schema against the research, decisions, and sliced migration.
Plain PostgreSQL + Drizzle stays (never Supabase).
## Audit (2026-12-28, `.dev/scripts/db-audit.ts`)
46 tables across `packages/client/src/db/schema.ts` + per-domain `*-schema.ts` modules.
**Already aligned**
- Shared schema, every app table owner-scoped by `user_id` FK
  `onDelete: cascade` (personal-tenant model); app-level authz in tRPC.
- JSONB (never `json`) for evolving document payloads (deck, workbook,
  scene, CAD program, settings, layout, chat parts) with filterable
  fields promoted to columns where queried (music analysis, video
  metadata, track title/artist).
- `timestamptz` (`withTimezone: true`) on all app tables.
- text + app-validated kind/status (no pg enums to rewrite later).
- Bytes outside Postgres: music objects on disk, git repos as repos.
- Unique constraints for natural keys (document fileKey, follows/likes
  pairs, share token, keychain vault per user).
**Gaps vs research**
1. No workspace/tenant layer and no RLS — isolation is app-code only;
   a missed `where userId` is a cross-user leak. No composite
   `(owner, id)` FKs.
2. 33 serial PKs — enumerable ids in URLs/MCP; new tables should be
   UUIDv7 (client-generatable, time-sortable); bigint identity only
   for internal append tables (audit/outbox/jobs).
3. Most FK/owner columns were unindexed (fixed slice 1, below);
   list queries sort by `updated_at` without a supporting index.
4. JSONB payloads carry no `schema_version` column and no GIN/expression
   indexes; validation is per-feature normalizers, not one contract.
5. No unified `nodes` identity — diagrams/presentations/workbooks/
   scenes/CAD/illustrator/documents are parallel tables, so
   permissions/trash/search/comments/versions would be rebuilt per type.
   Playlist `trackIds`/`itemIds` jsonb arrays have no FK integrity.
6. Chat has no per-conversation sequence (global serial + created_at
   ordering; cursor-skip risk) and no read cursor.
7. No audit log, outbox, or version-snapshot tables; history is
   per-feature (music history, playlist details jsonb).
8. Migrations run via `db:push` in dev; no expand-contract discipline,
   no concurrent-index / NOT VALID pattern documented for production.
9. Pool was unconfigured (pg defaults); no statement/idle timeouts,
   no PgBouncer story, no `pg_stat_statements`, no backup/PITR
   (PLAN DB PITR row), soft-delete only in keychain/playlist details.
10. Auth tables (Better Auth) use timestamp without timezone —
    upstream schema, leave; convert only if Better Auth allows.
11. Search is per-panel; no `search_chunks` projection, tsvector/GIN,
    pg_trgm, or pgvector. MCP/API tokens: no hashed-token table yet.
## Decisions (defaults; the maintainer can override)
- D1 Tenancy: keep shared schema; introduce `workspaces` (personal
  workspace per user auto-created) + `workspace_id` on tenant rows
  when sharing/collaboration lands, RLS as defense-in-depth
  (non-owner app role, FORCE, `SET LOCAL app.workspace_id`,
  fail-closed policy, composite FKs since FK checks bypass RLS).
  Until then `user_id` is the tenant key and db-audit enforces it.
- D2 IDs: UUIDv7 for every new user-visible table via
  `uuidv7PrimaryKey()` (`packages/client/src/db/uuidv7.ts`); existing serial
  tables migrate only when touched for another reason (no big-bang).
  Enforced by `.dev/scripts/db-audit.ts` in verify: the 32 legacy serial
  tables are an allowlist ratchet that only shrinks (issue #305).
- D3 Nodes: new document-like types register in a `nodes` identity
  table + 1:1 subtype; existing types backfill opportunistically.
  Folders = adjacency list + recursive CTE until measured otherwise.
- D4 JSONB: payload tables get `schema_version integer not null
  default 1` + Zod validation at the procedure boundary; promote
  hot keys to columns/generated columns; GIN `jsonb_path_ops` only
  where containment queries exist. Verify no jsonb double-encoding
  on the node-postgres path with an inside-JSONB query test.
- D5 History: CRUD current state; append logs only where history is
  the product — `audit_events` (same txn), `outbox` (NOTIFY as
  wake-up poke only), doc version snapshots, CRDT update log if/when
  realtime collaboration lands. No global event sourcing.
- D6 Chat: add per-conversation `seq` from a counter row +
  `last_read_seq` participant cursor; keyset pagination.
- D7 Migrations: production = drizzle-kit generate + migrate, never
  push; expand-contract, `lock_timeout`, `CREATE INDEX CONCURRENTLY`
  outside transactions, `NOT VALID` + `VALIDATE` for FK/check adds.
- D8 Search in Postgres: `search_chunks` projection, weighted
  generated tsvector + GIN, pg_trgm for filenames, pgvector HNSW
  when semantic search is picked; permission filter in-query.
- D9 Files: content-addressed `blobs` (sha256) + object storage for
  bytes, derivatives as blobs + idempotent jobs; bytea only for
  small CRDT snapshots. Git stays bare repos, metadata in PG.
- D10 Ops: `pg_stat_statements` on, slow-query log, pool bounded
  (slice 1), PgBouncer transaction mode at scale, PITR backups with
  restore drills (PLAN DB PITR row), Testcontainers/PGlite DB tests incl.
  cross-tenant suite once RLS lands. Partitioning only for huge
  append tables (audit/messages/doc_updates), not day one.
- D11 Tokens: MCP/API tokens stored SHA-256 hash + prefix, scopes,
  workspace-bound, expiry, soft-revoke, never above user perms.
## Slices
1. **Done (this branch):** indexes on every FK/owner column +
   `(user_id, updated_at)` list indexes (23 tables, additive —
   `db:push` on merge); bounded pool with statement/idle-in-tx
   timeouts, env-tunable; `.dev/scripts/db-audit.ts` gate (owner scoping,
   FK indexes, timestamptz; serial count reported as ratchet).
2. `schema_version` on jsonb document tables + inside-JSONB test.
3. `audit_events` + `outbox` tables and same-txn write helper.
4. **Done (#297):** chat per-conversation `seq` from the
   `conversations.last_seq` counter (allocated in the insert txn under
   the conversation row lock) + owner `last_read_seq` cursor +
   keyset pagination (`chat.messages.page`/`markRead`); legacy NULL
   seqs backfill in id order on first access, counted as read.
5. Workspaces + `workspace_id` backfill + RLS + cross-tenant tests
   (gated on sharing/collaboration decision).
6. `nodes` identity for new types; playlist items join tables.
7. **Done (#299):** search projection — `search_chunks` weighted
   generated tsvector + GIN, pg_trgm GIN on title, `node_id` FK,
   writer/query in `packages/server/src/search-projection.ts` (fused
   FTS + trigram ranking, owner/workspace filter in-query), `search`
   tRPC router (`query`/`index`/`remove`/`stats`, auto-MCP), and the
   `search.reindex`/`search.remove` outbox consumer for rebuilds.
   Embedding columns + semantic fusion arrive with the pgvector pick.
8. Production migration discipline + PITR backup/restore drill.
9. Hashed MCP/API token table when token auth is built.
Each slice: worktree off dev, PR into dev, `db:push` (dev) /
generated migration (prod) + API restart on merge, db-audit green.
