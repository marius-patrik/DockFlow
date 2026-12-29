# DB audit — current schema vs database-design research

> **Status (2026-12-29): dated audit snapshot (2026-12-28 base).** DB wiring is BACKLOG after TODO zero. Since this audit: committed `drizzle/` migrations, backup/restore, workspace/role/invite schema, and audit/outbox/blob/idempotency/search foundations have landed; wiring + verification remain PLAN BACKLOG rows. Verdict/counts/gaps below describe the audit base, not current `dev`.

Date: 2026-12-28. Base: `dev` `ebd8889e`, branch `agent/db-audit`.
Research: `~/workspace/research_notes/database-design-20261227-2302/report.md`
(index-only evidence; recommendations, not verified facts).
Method: static audit of `src/db/*.ts`, `src/server/**` (600 files),
`.dev/scripts/`, `.dev/ops/`, `drizzle.config.ts`, `package.json`. Live DB was not
queried (no row counts, no `pg_stat_*`, no EXPLAIN); counts below are
schema/code counts, reproducible by grep over the paths above.

## Verdict

Dockflow today is a **single-tenant-per-user CRUD + JSONB-blob** schema:
isolation is `user_id` + app-level filters only, documents are opaque
blobs in per-app tables, and schema changes ship by `db:push` with **zero
committed migrations and no backup/PITR**. That is coherent for a
single-owner dev app and several choices already match the research
(timestamptz, jsonb, cascade-owned children, bytes/git on disk, ephemeral
presence, no premature partitioning/Redis/search cluster). It is not yet
the research target (workspace tenancy, unified `nodes`, RLS
defense-in-depth, audit/outbox/jobs, versioned concurrency, search
projection, object-store blobs), and the two gaps that can lose or leak
data now — migrations/backup and app-only isolation — outrank every
modelling gap.

## Counts

| Measure | Count |
|---|---|
| Tables (`pgTable` literals, 8 schema files) | 46 |
| Tables in `src/db/schema.ts` alone (580 lines) | 32 |
| Tables with `user_id` | 41 / 46 |
| `workspace_id` columns / `nodes` table / RLS policies | 0 / 0 / 0 |
| Serial (int4) PKs | 33 |
| Text PKs (Better Auth ×4, keychain ×2) | 6 |
| `user_id`-as-PK singleton tables | 7 |
| JSONB columns / tables containing JSONB | 27 / 19 |
| FK references (53 cascade, 1 set-null) | 54 |
| Indexes / unique indexes / unique columns | 16 / 4 / 4 |
| Tables with no index at all | 32 (9 PK/unique-covered; **23 with unindexed FK/filter columns**) |
| CHECK constraints | 0 |
| `kind/status/type/role/mode/residency/source/visibility/repeat` text columns (no CHECK) | 19 |
| Timestamps total / with timezone | 83 / 71 (12 zone-less, all Better Auth) |
| `deleted_at` / `version` / `schema_version` columns | 0 / 0 / 0 (1 `trashed_at`, keychain) |
| NOT NULL columns | 287 |
| Committed migrations (`drizzle/*.sql`) | **0** |
| Server `eq(...userId)` isolation filters | 298 in 72 files |
| Server `.transaction(` calls | 2 in 2 files |
| Manual `updatedAt: new Date()` writes | 63 in 38 files |
| `assertWriteBaseCurrent` optimistic-concurrency call sites | 10 (all optional-input) |
| `ilike` search sites / FTS / vector / `search_chunks` | 9 / 0 / 0 / 0 |
| Audit / outbox / jobs / idempotency / api-token tables | 0 / 0 / 0 / 0 / 0 |
| Versions: drizzle-orm / drizzle-kit / driver | 0.45.4 / 0.31.11 / `pg` (node-postgres) |

Table inventory by file: `schema.ts` 32 (layouts, user_settings,
diagrams, illustrator_documents, presentations, sheet_workbooks,
blender_scenes, cad_designs, db_connections, conversations,
chat_messages, 16 music_*, 3 video_*, ssh_hosts, user_active_host);
`auth-schema.ts` 4 (user, session, account, verification);
`browser-schema.ts` 4; `keychain-schema.ts` 2; clipboard, document,
github-auth, pdf 1 each.

## Already aligned with the research

- `timestamptz` on all 71 app timestamps; `jsonb` never `json`.
- Aggressive NOT NULL (287) and real FKs with cascade for owned children
  (53/54) — no polymorphic `(type,id)` columns in the schema proper.
- Bytes and git stay out of Postgres: music objects under `data/`,
  repos on disk, no `bytea` anywhere. Presence is an in-memory `Map`
  (CAD), never persisted.
- Good pockets: `music_tracks` composite `(user_id, …)` indexes;
  `document_states` unique `(user_id, file_key)`; unique pair indexes on
  follows/likes/blocks; keychain client-generated UUID text ids bound
  into AEAD AAD; encrypted `db_connections` passwords and GitHub token;
  CAD share-link tokens/passwords stored hashed.
- Research §3 Bun.sql JSONB double-encode gotcha does **not** apply:
  driver is node-postgres (`src/db/index.ts`), not `Bun.sql`.
- Correctly deferred: partitioning, sharding, Redis, search cluster,
  schema/db-per-tenant (research §7/§9/§17/§19).

## Gaps by research section

- **§1/§2 Tenancy & nodes — absent.** No `workspaces`,
  `workspace_members`, personal-workspace row, `nodes`, subtype FKs, or
  `node_shares`. Sharing is reinvented per app: music shares table,
  CAD shares/links/comments/activity inside a JSONB state blob,
  image/video share tokens. Seven document-like tables (diagrams,
  illustrator, presentations, sheets, blender, CAD, document_states)
  duplicate `serial id + user_id + name + jsonb + timestamps` with no
  shared identity for permissions/trash/search/comments/versions.
  Files are filesystem paths (`video_library_items.path`,
  `document_states.file_key`, `browser_downloads.path`), not nodes.
- **§15 RLS — absent, and currently impossible as defence.** No
  policies, no `set_config('app.workspace_id')`, app connects as the
  embedded-cluster owner (`dockflow`) via one `DATABASE_URL`; owners
  bypass RLS without FORCE. The only restricted role, `dockflow_panel`,
  guards the Database panel's raw SQL, not app queries. Isolation =
  298 hand-written `userId` filters; one missed filter on a serial id
  is an IDOR. `user.host_access` is the real machine-access boundary.
- **§5 Migrations — the largest operational gap.** `drizzle/` does not
  exist in git; plans repeatedly say "db:push on merge". Push is
  dev-only per research: rename detection can become drop+add (data
  loss), no reviewable SQL, no expand–contract, no migration test from
  empty/previous release, no advisory lock, no separate migrator role.
- **§18 Backup/DR — absent.** No `pg_dump`, WAL archiving, PITR,
  restore drill, or per-user export/erasure job in `.dev/ops/` or
  `.dev/scripts/`; single embedded cluster in `.postgres-data/` plus
  un-backed-up `data/` bytes (music objects, GitHub tokens, profile
  mirrors) that a DB-only backup would not cover anyway.
- **§3/§10 JSONB & concurrency.** 27 JSONB columns, none with a
  `schema_version` column, size CHECK, or GIN index; settings and
  layouts are one whole-blob row per user (every save rewrites the
  blob; layouts cannot be multiple/named). No `version` column
  anywhere: optimistic concurrency is optional `baseUpdatedAt` +
  check-then-write (`assertWriteBaseCurrent`, 10 sites), not atomic
  `WHERE version = $expected`, and absent entirely on most blob saves
  (last-write-wins). `updated_at` is maintained by 63 manual writes,
  no DB trigger; raw SQL/jobs bypass it.
- **§6 Indexing.** Postgres does not auto-index FK children; 23 tables
  have unindexed FK/filter columns, including `chat_messages.
  conversation_id` (every history load), all document-like tables'
  `user_id`, `music_podcast_episodes.(podcast_id,user_id)`,
  `music_share_comments.share_id`, `video_*`. Only 14/46 tables declare
  any index.
- **§12/§14 IDs & constraints.** 33 serial int4 PKs are enumerable in
  URLs/API/MCP and overflow at 2.1B; no UUIDv7, no bigint identity.
  0 CHECK constraints over 19 status/kind text columns and all ranges
  (rating, port, page, rotation, position). `user.email` unique is
  case-sensitive text (no `lower()`/citext). `integer size_bytes` on
  browser_downloads/music_tracks/video_library_items overflows >2 GiB
  files. Dangling references by design: `music_acquisitions.track_id`
  and `music_history.track_id` are bare integers (no FK);
  `music_playlists.track_ids` / `video_playlists.item_ids` are JSONB
  id arrays (no FK, no order-key table); playlist collaborators/trash/
  history hide in `details` JSONB.
- **CAD sentinel rows (integrity + scale).** CAD versions, recovery,
  and collaboration state are extra `cad_designs` rows identified by
  magic name prefixes, with no unique index on name: concurrent
  `saveState` can duplicate the collab row, every list must filter
  sentinel names in app code, and `sharedWithMe` scans **all** collab
  rows (`LIKE prefix%`, no index) then N+1-loads each design. This is
  the polymorphic/blob pattern research §1 warns against, in-row.
- **§1 Agent.** `conversations`/`chat_messages` model single-user AI
  chat (LiteLLM/ACP/assistant kinds), not multi-user chat: no participants,
  no per-conversation `seq`, no `client_id` idempotent send, no
  `last_read_seq`, no sender. Fine for AI chat; a different schema is
  needed if human chat lands — do not stretch these tables.
- **§8 Search.** No FTS/vector/`pg_trgm`/`search_chunks`; search is
  `ilike` (9 sites) + filesystem/ripgrep. No permission-filtered
  projection exists to leak from — or to query via MCP.
- **§9 Blobs.** Local `data/` + path strings instead of
  content-addressed `blobs` + object storage + presigned URLs; no
  `file_versions`, derivatives table, refcount/GC, or per-user quota
  (`storage_bytes`). Acceptable single-host; blocks multi-host.
- **§10/§22 Audit, outbox, jobs, MCP tokens, idempotency — absent.**
  No `audit_events` (MCP/host actions unaudited in DB), no outbox
  (realtime is in-process; NOTIFY unused), no durable `jobs` table
  (acquisitions/analysis are status columns + in-process work), no
  `idempotency_keys` for MCP/API mutations, and MCP auth is one env
  bearer (`DOCKFLOW_MCP_TOKEN`) acting as the owner/first user — no
  per-user token table, scopes, expiry, revocation, or `last_used_at`.
  Plaintext secrets at rest: `session.token`, `account` access/
  refresh/id tokens, `verification.value` (Better Auth defaults),
  `music_shares.token` (unique but unhashed).
- **§11 Soft delete.** No `deleted_at` anywhere except keychain
  `trashed_at`; deletes are hard (147 `.delete(` sites). No trash/
  restore for documents, no purge/retention job, no erasure pipeline
  beyond FK cascade from `user`.
- **§16/§21 Pooling & observability.** `new Pool({ connectionString })`
  with pg defaults (max 10), no `statement_timeout`/
  `idle_in_transaction_session_timeout` on the app pool (timeouts exist
  only in the external-DB panel drivers), no PgBouncer, no
  `pg_stat_statements`, no slow-query/outbox/job metrics. Fine at
  current scale; invisible when it stops being fine.
- **§20 Testing.** Only `.dev/tests/unit/database-helpers.test.ts` touches
  the DB area; no real-Postgres integration suite, migration test,
  cross-user isolation test, or JSONB-inside query test.
- **Domain notes.** Sheets = workbook blob (no sparse `cells`
  projection for search/export/MCP queries); documents = Tiptap JSON +
  file on disk (no CRDT snapshot/update log — collaboration is
  check-out lock + blob save); settings = one blob (research:
  per-key rows); layouts = one row/user (research: named layouts);
  `DATABASE_URL` unset silently degrades to localStorage-only
  (`getDb()` returns null), a split-brain persistence mode.

## Risks, ranked

1. **P0 — Data loss:** push-only schema changes + no backup/PITR/
   restore drill + bytes outside the DB. One bad push or disk loss is
   unrecoverable.
2. **P0 — Cross-user leak:** app-only `userId` filtering over
   enumerable serial ids, owner-role connection, no RLS, no isolation
   tests. Open registration + `host_access` raises the stakes.
3. **P1 — Silent overwrite:** whole-blob saves, optional non-atomic
   `updatedAt` checks, sentinel-row races, JSONB id arrays dangling.
4. **P1 — Integrity drift:** 0 CHECKs, unindexed FKs (chat history
   seq-scans as messages grow), int4 `size_bytes`, case-sensitive
   email uniqueness, unhashed share/session tokens.
5. **P2 — Sharing/search/MCP ceilings:** per-app share blobs
   (full-scan `sharedWithMe`), no search projection, env-token MCP
   with no audit/scopes, no outbox/jobs for multi-instance realtime.

## Recommended sequence (expand–contract, no big-bang rewrite)

1. Baseline: generate the initial migration from the current schema,
   commit `drizzle/`, switch merges to generate+migrate, add
   pgBackRest/WAL-G or at minimum scheduled `pg_dump` + `data/`
   snapshot with a restore drill. (Research §5/§18.)
2. Cheap integrity: index every FK column (start `chat_messages`,
   document-like `user_id`s, podcast/share/video FKs); CHECKs for the
   19 status/kind columns + ranges; `bigint` for `size_bytes`; FKs or
   explicit no-FK comments for `track_id`; `lower(email)` unique;
   hash `music_shares.token`.
3. Concurrency: `version int` + `schema_version int` on blob tables,
   atomic `WHERE version = $expected` (409 on miss), `updated_at`
   trigger; split settings to per-key rows when next touched.
4. System tables: `audit_events`, `outbox_events`, `jobs`,
   `idempotency_keys`, `api_tokens` (hashed, scoped, expiring) —
   MCP writes audited with `actor_type='token'`.
5. Tenancy: `workspaces` + personal workspace per user +
   `workspace_members`; add `workspace_id` expand-style, backfill,
   then `nodes` + `node_shares` and migrate document-like tables and
   CAD sentinel rows onto it. Only then RLS: non-owner app role,
   `FORCE ROW LEVEL SECURITY`, `SET LOCAL` context, cross-tenant CI
   tests. (Research §2/§15.)
6. Search projection (`search_chunks` + FTS/`pg_trgm`, embeddings
   later) and content-addressed blobs/object storage when multi-host
   or sharing demands it. Keep deferring partitioning, sharding,
   Redis, and a search cluster until measured. (Research §7–§9/§19.)
