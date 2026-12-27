# Database design — research integration plan

Source: deep research 2026-12-27/28 (23 sections, index-only confidence;
exact Drizzle/Bun API names to re-check against installed versions —
drizzle-orm 0.45.4, pg 8.23). This doc is the contract: audit of the
current schema against the research, decisions, and sliced migration.
Plain PostgreSQL + Drizzle stays (never Supabase).

## Audit (2026-12-28, `scripts/db-audit.ts`)

46 tables across `src/db/schema.ts` + per-domain `*-schema.ts` modules.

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
   (PLAN #65), soft-delete only in keychain/playlist details.
10. Auth tables (Better Auth) use timestamp without timezone —
    upstream schema, leave; convert only if Better Auth allows.
11. Search is per-panel; no `search_chunks` projection, tsvector/GIN,
    pg_trgm, or pgvector. MCP/API tokens: no hashed-token table yet.

## Decisions (defaults; Patrik can override)

- D1 Tenancy: keep shared schema; introduce `workspaces` (personal
  workspace per user auto-created) + `workspace_id` on tenant rows
  when sharing/collaboration lands, RLS as defense-in-depth
  (non-owner app role, FORCE, `SET LOCAL app.workspace_id`,
  fail-closed policy, composite FKs since FK checks bypass RLS).
  Until then `user_id` is the tenant key and db-audit enforces it.
- D2 IDs: UUIDv7 for every new user-visible table; existing serial
  tables migrate only when touched for another reason (no big-bang).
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
  restore drills (PLAN #65), Testcontainers/PGlite DB tests incl.
  cross-tenant suite once RLS lands. Partitioning only for huge
  append tables (audit/messages/doc_updates), not day one.
- D11 Tokens: MCP/API tokens stored SHA-256 hash + prefix, scopes,
  workspace-bound, expiry, soft-revoke, never above user perms.

## Slices

1. **Done (this branch):** indexes on every FK/owner column +
   `(user_id, updated_at)` list indexes (23 tables, additive —
   `db:push` on merge); bounded pool with statement/idle-in-tx
   timeouts, env-tunable; `scripts/db-audit.ts` gate (owner scoping,
   FK indexes, timestamptz; serial count reported as ratchet).
2. `schema_version` on jsonb document tables + inside-JSONB test.
3. `audit_events` + `outbox` tables and same-txn write helper.
4. Chat `seq` + read cursors.
5. Workspaces + `workspace_id` backfill + RLS + cross-tenant tests
   (gated on sharing/collaboration decision).
6. `nodes` identity for new types; playlist items join tables.
7. Search projection (`search_chunks`, tsvector/GIN, pg_trgm).
8. Production migration discipline + PITR backup/restore drill.
9. Hashed MCP/API token table when token auth is built.

Each slice: worktree off dev, PR into dev, `db:push` (dev) /
generated migration (prod) + API restart on merge, db-audit green.
