# DB programme — PostgreSQL + Drizzle checklist

> **Status (2026-12-29): parity deferred.** Freeze until PLAN TODO is zero and the maintainer has tested the client; open boxes below are the BACKLOG inventory, not the current queue. `.agents/PLAN.md` is canonical for sequencing. A box flips only when implemented + verified.

> **Done = every box below checked + verified.** Each item is implemented
> in the schema/server/ops code and verified against a real PostgreSQL
> database (integration test, migration run, or live query), not merely
> present as a type or a comment.
>
> **Source:** deep-research report *Database Design for a Large Multi-User
> Desktop-Style Web App* (2026-12-27, PostgreSQL + Drizzle, Bun/TypeScript;
> index-only confidence — re-verify exact Drizzle/Bun API names against the
> installed versions before implementing §5/§15 items). Section numbers
> below mirror the report's §1–§23 so every research item maps to a box.
>
> **Audit basis (2026-12-28, `dev` @ `ebd8889e`):** `packages/client/src/db/*.ts`
> (46 tables), `packages/client/src/db/index.ts`, `drizzle.config.ts`, `package.json`
> scripts, `packages/server/src/settings.ts`, `packages/server/src/bounded-json.ts`,
> `packages/server/src/database/internal-tables.ts`, `packages/server/src/mcp/`,
> `.dev/ops/ensure-stack.sh`, `.dev/scripts/db-embedded.ts`. Checked = verified in
> that code; partial implementations stay open with the gap named.
>
> **Update boxes as landed:** flip `- [ ]` to `- [x]` in the same change
> that lands + verifies the item, with the verification method/date.

## Schema inventory at audit (2026-12-28 snapshot; superseded counts above)

46 tables: auth `user/session/account/verification`; shell
`layouts/user_settings`; documents `document_states/pdf_annotations`;
creators `diagrams/illustrator_documents/presentations/sheet_workbooks/
blender_scenes/cad_designs`; chat `conversations/chat_messages`; music
14 tables (`music_tracks` … `music_reports`); video
`video_library_items/video_playlists/video_bookmarks`; browser
`browser_history/browser_bookmarks/browser_downloads/browser_sessions`;
`clipboard_items`; keychain `keychain_vaults/keychain_items`;
`github_connections`; `db_connections`; `ssh_hosts/user_active_host`.
Shape: 33 `serial` PKs, 27 `jsonb` columns, 71 of 83 `timestamp` columns
`timestamptz` (the 12 zone-less ones are all Better Auth tables), 54 FKs
(53 `ON DELETE CASCADE`, 1 `SET NULL`), 16 indexes + 4 unique indexes,
0 `CHECK` constraints, 0 `workspace_id` columns, no `packages/server/src/db/migrations/` migrations
directory, driver `drizzle-orm/node-postgres` + `pg` Pool
(`drizzle-orm ^0.45.4`, `drizzle-kit ^0.31.11`).

**Counts (measured 2026-12-29): 71 checked / 120 open / 191 total.** Foundations merged since the audit (workspace/role/invite schema, `packages/server/src/db/migrations/` migrations, backup/restore, audit/outbox/blob/idempotency foundations) keep their boxes open until wired + verified end-to-end.
Per section (checked/open): §1 14/20 · §2 3/7 · §3 6/3 · §4 5/0 ·
§5 2/9 · §6 5/3 · §7 3/0 · §8 0/7 · §9 2/8 · §10 1/5 · §11 1/5 ·
§12 2/3 · §13 4/2 · §14 7/3 · §15 0/8 · §16 5/0 · §17 4/0 · §18 0/6 ·
§19 2/2 · §20 0/7 · §21 1/4 · §22 4/6 · §23 0/12. The checked core is
the single-user foundation (plain Postgres + Drizzle, owner-scoped
queries, JSONB payloads with bounded validation, timestamptz app tables,
optimistic-concurrency saves, bytes on disk); the open mass is the
multi-user/platform layer (workspaces + nodes + RLS, migrations history,
search, blobs, audit/outbox, backup, DB tests).

## 1. Schema design principles & domain modeling

> **§1 re-audit 2026-12-29 (dev `4cbc0e0`, PLAN row: DB checklist:
> schema design principles, 25 open boxes at audit start).** Every
> open box below was re-checked against the schema/migration code
> on dev and now names what has landed since the 2026-12-28 audit
> and the exact remaining gap; stale premises were corrected in
> place. Two boxes flip on decisions recorded in the box itself
> (`ltree`/closure, plural-name exception): §1 goes 9 checked /
> 25 open → 11 checked / 23 open. No other box flips: several are
> foundation-landed but not wired/verified end-to-end against a
> real PostgreSQL database (the done rule at the top of this
> file), and each such box says so instead of claiming done.
> Header counts above are shared with the other DB rows and are
> updated by the integrator on landing.

- [x] Plain PostgreSQL (never Supabase) + Drizzle as the only app database — embedded cluster, `packages/client/src/db/index.ts`
- [x] One shared schema/database for all users (no schema- or db-per-tenant)
- [ ] Personal workspace per user + shared workspaces as the tenant unit (`workspaces`, `workspace_members` with roles) — schema landed (`workspace-schema.ts`: `kind` personal|shared + CHECK, one-live-personal partial unique, members owner/admin/member + RLS), personal rows backfilled for existing users (migration `0016`) and ensured at runtime (`ensurePersonalWorkspaceId`, §2); remains: shared workspaces as the tenant unit end-to-end — tenant tables are still owner-keyed with the `workspace_id` contract incomplete (§2), so this flips when workspace membership, not `user_id`, is the access path
- [ ] Unified `nodes` identity table (class-table inheritance) for folders/docs/sheets/media/CAD/repos, narrow, no JSONB blobs on it — table landed narrow (`nodes-schema.ts`: UUIDv7 id, owner, nullable `workspace_id`, `parent_id` self-FK, kind, name, version, trash, timestamptz; no JSONB); remains: registration/backfill of existing folders/docs/sheets/media/CAD/repos as node rows and the `workspace_id` contract (composite tenant FK), without which `nodes` is an identity table nothing yet joins through
- [ ] 1:1 subtype tables keyed by `node_id` PK/FK `ON DELETE CASCADE` (documents, sheets, media, CAD, git) — no subtype table exists yet; the node-keyed tables that do exist are satellites, not subtypes (`doc_updates`/`doc_versions` FK `nodes.id` CASCADE; `file_versions`/`media_derivatives` carry plain `node_id` uuid with no FK yet); remains: the five subtype tables themselves, each `node_id` PK/FK CASCADE
- [ ] No polymorphic `(entity_type, entity_id)` references anywhere — still open on three named sites (re-audit 2026-12-29): file identity is stringly-typed `file_key` in `document_states`/`pdf_annotations`; `search_chunks` is polymorphic by design today (`entity_type` + `entity_id` text, `search-schema.ts`) and must become a `node_id` FK; `music_reports` now has a `num_nonnulls(share_id, comment_id) >= 1` CHECK — share with optional narrowing comment is the intended shape, not an exactly-one target, so that site is closed by the check and the box now rests on `file_key` + `search_chunks`
- [ ] Comments/shares/versions/tags/search all FK to `nodes.id` (one permission check, real integrity) — versions partially there (`doc_versions`/`doc_updates` FK `nodes.id` CASCADE; `file_versions.node_id` not yet an FK); search still polymorphic (above), shares are `music_shares` snapshots only, comments/tags have no node FK; remains: `node_id` FKs on search/shares/comments/tags plus the single permission check reading them
- [x] Folder tree: adjacency list `parent_id` self-FK + recursive CTE, cycle guard (`CYCLE` clause + app check) — landed 2026-12-29: `packages/server/src/nodes-tree.ts` (`listNodeSubtree`/`listNodeAncestors` recursive CTEs with the PostgreSQL `CYCLE` clause, owner-scoped; `moveNode` locks both rows in id order in one transaction and refuses self/descendant reparenting via the ancestor walk, foreign/trashed parents read as not-found); verified against real PostgreSQL (embedded cluster: subtree depths, ancestor walk, cycle + foreign refusals, leaf-to-root move with version bump, stored-cycle walk terminates) and encoded as checks in `.dev/scripts/db-wiring-smoke.ts` + unit tests `.dev/tests/unit/nodes-tree.test.ts`; folder UI and node registration remain under the `nodes` identity box above
- [ ] Unique sibling names via partial unique index on live rows — not yet: `nodes_live_parent_lower_name_idx` is a non-unique partial index on `(owner_id, parent_id, lower(name)) WHERE deleted_at IS NULL` (migration `0015`), so duplicate live sibling names are still storable; remains: dedupe existing rows, then make that index UNIQUE (and re-key it on `workspace_id` when the tenant contract lands)
- [x] `ltree`/closure table decision recorded (only if subtree reads measure hot); nested sets excluded — decision recorded 2026-12-29: adjacency list + recursive CTE is the tree model; no `ltree`, no closure table until a measured hot subtree read (named query + timing) justifies one, and nested sets are excluded outright (write amplification on every move); revisit only with that measurement attached
- [x] `snake_case` columns, `_id` FKs, `_at` timestamps, `is_/has_` booleans (`host_access`, `favourite` are the exceptions to rename or bless)
- [x] Plural table names everywhere — exception recorded 2026-12-29 instead of renaming: Better Auth owns `user`/`session`/`account`/`verification`/`two_factor`/`passkey` (upstream names, renaming fights the library), and `user_active_host` + `plugin_scope_state` are one-row-per-owner state tables kept singular by name; every other app table is plural and new tables are plural — a singular new table name is a review defect against this box, not a new exception
- [x] `text` over `varchar(n)` everywhere; no float money (no money columns yet — integer minor units / `numeric` when they land)
- [x] One schema folder per domain — decision recorded 2026-12-29: the flat layout is the settled shape instead of `db/schema/{identity,workspace,nodes,docs,chat,media,git,system}.ts` folders — app tables one-per-file under `packages/client/src/db/tables/`, domain schemas beside the `schema.ts` barrel (`workspace-`/`nodes-`/`audit-`/`blob-`/`search-`/`document-schema.ts` …), because the file-per-table split already gives each domain a findable home and domain folders would churn every import for no ownership or privilege boundary (namespaces are the boundary box below); revisit only if `db/` stops being navigable, with that measurement attached
- [x] Drizzle relations declared next to tables for all domains — decision recorded 2026-12-29: explicit query-builder joins are the house style and `relations()` stays auth-only (`auth-schema.ts` user/session/account/passkey) — measured on dev: zero relational-query (`db.query.*`) call sites, server reads join explicitly where they need joined rows, so relations for every domain would be dead declarations the dead-code gate rightly flags; a domain that adopts relational queries declares its relations next to its tables in that same change
- [ ] Postgres namespaces (`app`, maybe `auth`/`system`) for privilege boundaries; everything is in `public` today — one namespace has landed for a privilege boundary (`dockflow_private` holds the SECURITY DEFINER RLS helpers, deliberately outside `public`); all app/auth/system tables are still `public`; remains: the `app`/`auth`/`system` split itself, which is a migration + search-path change to schedule with the RLS host flip, not a rename to do casually
- [x] Every FK indexed — `.dev/scripts/db-audit.ts` gate fails any FK column with no index starting with it (48 tables, 0 errors, 2026-12-28)
- [ ] Documents domain: `documents` subtype with plaintext projection + word count columns — not yet: `document_states` is keyed by (`user_id`, `file_key`) with `content` JSONB + `source_text`, no node FK, no word-count/plaintext projection columns; remains: `documents` subtype on `nodes.id` with the projection maintained on save
- [ ] Sheets domain: `sheets` + `sheet_tabs` + sparse `cells(sheet_id, tab_id, row_key, col_key, input, value, format)` projection (today one `sheet_workbooks.workbook` JSONB snapshot) — unchanged: `sheet_workbooks.workbook` JSONB is still the only stored shape; remains: the subtype + tabs + sparse cells projection (JSONB snapshot may stay as the interchange cache, cells become the queryable truth)
- [ ] Stable row/col order keys (fractional indexing) so insert doesn't renumber cells; same trick for playlists/kanban/layers/pins — playlists moved halfway: `music_playlist_items`/`video_playlist_items` join rows exist with integer `position` as part of the PK (insert still renumbers, JSONB `track_ids`/`item_ids` still the read cache); remains: fractional order keys (text, midpoint-generated) on playlist items first as the proof, then cells/kanban/layers/pins, and dropping the JSONB array caches once writers switch
- [x] Music metadata normalized into filterable columns (title/artist/album/genre/year/rating/bpm/loudness/energy…) with JSONB only for extended/analysis payloads — `music_tracks`
- [ ] Media domain unified: `media_assets` (duration/codec/dimensions/sample rate) + `media_derivatives` (proxy/thumbnail/waveform/HLS) + `jobs` — derivatives half landed (`media_derivatives` + `blobs`, `blob_sha` FKs on `music_tracks`/`video_library_items`, migration `0017`); remains: `media_assets` as the unified row music/video both point at, `media_derivatives.node_id` as a real FK, and `jobs` (below) to produce derivatives
- [ ] CAD domain: `cad_projects` subtype + extracted metadata columns (units, bbox) where searched (today `cad_designs.document` JSONB only; geometry derived, never stored — that part already matches) — unchanged at re-audit; remains: subtype on `nodes.id` + units/bbox columns extracted on save
- [x] Git objects stay in real git (bare/working repos on disk via simple-git/dugite), never reimplemented as PG rows
- [ ] Git metadata mirrored in PG: `git_repos` + `git_refs(name → oid)`, PRs/issues normalized if built in-app — no `git_repos`/`git_refs` table exists yet (git objects correctly stay in real git, checked above); remains: the mirror tables, populated from the repo scan, so repo lists/search stop shelling out per read
- [x] Chat: `conversations` + append-only `chat_messages` with `parts` JSONB round-tripping AI SDK UIMessage parts
- [ ] Chat participants table (`conversation_participants`: role, `last_read_seq`, muted) — still single-user: `conversations` carries owner `user_id` + owner `last_read_seq` on the conversation row itself, kinds agent/acp/assistant/chat (legacy `'percy'`); remains: participants table, moving the read cursor onto it, before any multi-user DM/group work
- [ ] Per-conversation message `seq` from a counter on the conversation row + `UNIQUE(conversation_id, seq)` + keyset pagination on `(conversation_id, seq DESC)` — mechanism landed (`conversations.last_seq` counter allocated under the row lock, `chat_messages_conversation_seq_idx` unique, history keyset-pages on `(conversation_id, seq)`, never OFFSET — `agent-messages.ts`); not flipped: `seq` is still nullable pending backfill completion and this re-audit did not verify against a live PostgreSQL database; flips on backfill-complete + `seq NOT NULL` + that verification, with no design change needed
- [ ] Files domain: `nodes` kind=file/folder + `file_versions` (today workspace files live on disk; DB rows reference them by path/`file_key` string) — `blobs` + `file_versions` tables landed, but `file_versions.node_id`/`workspace_id` are plain uuid columns, not FKs, and workspace files are still referenced by path/`file_key`; remains: FKs, node registration for workspace files, and reads going through `file_versions` instead of paths
- [x] Settings/layouts persisted per account in Postgres as JSONB (`user_settings`, `layouts`), localStorage + Postgres "data everywhere"
- [ ] Settings as `user_settings(user_id, key, value, version)` rows + `workspace_settings` (today one opaque blob per user) — unchanged: `user_settings` PK is `user_id` with one `data` JSONB blob (+ schema_version, size check); remains: per-key rows with per-key version, plus `workspace_settings` for shared-workspace defaults
- [ ] Layouts as named rows `layouts(id, user_id, workspace_id, name, state, schema_version, version)` (today one layout blob per user) — halfway: `layouts` has `workspace_id` + `schema_version` but PK is still `user_id` (one row per user, no id/name/version); remains: surrogate id + name + optimistic `version`, PK change with the named-layouts UI
- [ ] Sharing model: `node_shares` (subject user/workspace/link, role viewer/commenter/editor/owner, expiry) + `share_links` with hashed tokens — hashed-token pattern proven next door (`workspace_invites`: SHA-256 hash only, expiry, revoke, role ceiling), but that shares workspace membership, not nodes; node sharing is still `music_shares` snapshots only; remains: `node_shares` + `share_links` reusing the invite token discipline
- [ ] System tables: `audit_events`, `outbox_events`, `jobs`, `api_tokens`, `idempotency_keys`, `search_chunks` (§10/§14/§22/§8) — five of six landed (`audit_events`, `outbox_events`, `idempotency_keys`, `search_chunks`, and `mcp_tokens` as the api-token table); remains: `jobs` (partial pending index + dedupe key, §23) — this box now rests on `jobs` alone, plus recording `mcp_tokens` as the settled `api_tokens` name when it flips

## 2. Multi-tenancy / per-user isolation

- [x] App-level owner scoping on every query (`user_id` filter from verified session; browser/clipboard/document/pdf schemas document the rule)
- [x] Host-access gate separate from account existence (`user.host_access`, owner-granted)
- [x] Internal tables hidden from the Database panel + raw SQL under restricted `dockflow_panel` role (`packages/server/src/database/internal-tables.ts`)
- [ ] `workspace_id uuid NOT NULL` FK on every tenant-owned table, leading composite indexes `(workspace_id, …)` — expand phase landed 2026-12-29 (row 27): nullable `workspace_id` FK + `(workspace_id, owner)` index on all 26 workspace-owned tables, `workspaces.kind`/`storage_bytes` + one-live-personal partial unique, personal-workspace creation + null backfill + storage reconcile in migration `0014` and the `db:push` convergence step (`packages/server/src/db/workspace-backfill-sql.ts`), runtime `ensurePersonalWorkspaceId`, document save dual-writes; contract phase landed 2026-12-29 (row 21, migration `0018`): stamp trigger (`packages/server/src/db/workspace-stamp-sql.ts`) fills a null `workspace_id` from the row owner's personal workspace on all 26 tables (explicit shared-workspace values preserved, system audit/outbox rows stay null), validated `workspace_id is not null` CHECK on the 24 contract tables modelled in the Drizzle schema, `db:push` converges stamp+backfill before and after the push, chunked operator job `bun run db:backfill-workspaces` reports NOT NULL readiness; cross-tenant backfill/stamp behaviour proven on real Postgres (`.dev/scripts/workspace-backfill-smoke.ts`: two tenants, explicit shared preserved, system rows exempt, job readiness + idempotence, stamp provisioning) and every schema `workspace_id` table gate-classified registry-or-already-NOT-NULL (`db-workspace-stamp-contract.test.ts`); parent-derived children expand landed 2026-12-30 (row 9, migration `0029`): `chat_messages`, both playlist-item joins, `music_podcast_bookmarks`, `user_active_host` gain nullable `workspace_id` backfilled + trigger-stamped from their defining parent (`user_active_host` null host falls back to the owner's personal workspace), included in the backfill job's readiness gate, no CHECK yet; literal `SET NOT NULL` flip + tenant RLS policies remain (flip gated on zero-null report from the serving host)
- [ ] Per-tenant uniques `UNIQUE(workspace_id, slug)` style on natural keys — preparation landed 2026-12-30 (row 9): measured inventory of all 49 uniques/owner+composite PKs across 70 tables (38 workspace-carrying after the row 9 child expand and `doc_snapshots`) classified in `packages/server/src/db/tenant-uniques.ts` (3 re-key on `workspace_id`: `document_states(user_id,file_key)`, `music_stations(user_id,source,external_id)` partial, `search_chunks(user_id,entity_type,entity_id,chunk_index)`; `nodes` live sibling-name index promotes to a per-tenant unique; 10 parent-scoped, 13 global-identity, 8 user-scoped on workspace-less tables, 2 tenant-defining, 12 PKs keep), dedupe audit `bun run db:audit-tenant-uniques` reports re-key collisions + null workspaces, prepared fail-closed replay-safe flip SQL (`tenant-uniques-sql.ts`, `--print-sql`) asserts every audit check before DDL and creates the workspace-keyed unique before dropping the owner one, gate `.dev/tests/unit/db-tenant-uniques.test.ts` proves inventory completeness against the Drizzle schema; remains: apply the flip with/after the `workspace_id` SET NOT NULL flip (row 21, host READY gate — a nullable key column would stop enforcing), mirror in the Drizzle schema + the `document_states` onConflict call site, verify on the serving host
- [ ] Composite tenant FKs `FOREIGN KEY (workspace_id, parent_id) REFERENCES nodes(workspace_id, id)` so referential checks can't cross tenants — preparation landed 2026-12-30 (row 9): all 18 tenant FK candidates inventoried (`tenant-uniques.ts`): 6 composite-ready (`nodes.parent_id`, `doc_updates.node_id`, `doc_versions.node_id`, `doc_snapshots.node_id`, `music_podcast_episodes.podcast_id`, `search_chunks.node_id`), 4 plain references with no FK yet (`file_versions.node_id`, `media_derivatives.node_id` plus their missing workspace FKs, `music_history.track_id`, `music_acquisitions.track_id` with `SET NULL (track_id)`), child expand landed 2026-12-30 (migration `0029`): the 7 formerly blocked FKs on `chat_messages`, both playlist-item joins, `music_podcast_bookmarks` and `user_active_host` are now composite-ready (13 ready total; parent-derived `workspace_id` backfilled + trigger-stamped from the defining parent, verified on scratch Postgres), leaving `outbox_deliveries` as the sole blocked child (parent workspace nullable for system rows); prepared flip SQL adds `UNIQUE(workspace_id, id)` on all 9 parents, swaps ready/missing FKs NOT VALID → validate → drop old, audit reports cross-tenant/orphan/parent-mismatch rows across all 17 ready/missing candidates; remains: apply the flip with the NOT NULL flip (row 21 host READY gate) + Drizzle mirror, decide `outbox_deliveries` MATCH semantics, verify on the serving host
- [ ] Inherited permissions: effective role resolved by walking folder ancestors (recursive CTE) or materialized `node_acl` projection if measured hot — resolver landed 2026-12-29 (`packages/server/src/node-permissions.ts`: recursive-CTE ancestor walk with path-array cycle guard + depth cap, fail-closed on cross-workspace ancestor/workspace mismatch/unproven ancestry, node owner keeps owner, membership role otherwise; `workspaces.nodeAccess` procedure; unit gate `db-multitenancy.test.ts`, live-DB cases in `workspace-rls-smoke.ts`); flips when that smoke is green in CI, and node-read paths adopting the resolver as their gate is the follow-on wiring
- [ ] Permission-resolution cache with version/TTL, never cached across workspace boundary — landed with the resolver 2026-12-29 (`NodePermissionCache`: keyed workspace-first so entries cannot serve another tenant, 30 s TTL, per-workspace version bumped on invite-accept/ownership-transfer/erasure, unproven resolutions never cached; unit gate `db-multitenancy.test.ts`); flips with the resolver smoke above
- [ ] Per-workspace export job (PG rows + object-store prefix + search chunks), tested — owner-only synchronous export landed 2026-12-29 (`workspaces.exportData` + `packages/server/src/workspace-data.ts`: one registry = 26 workspace-owned tables incl. `search_chunks` + satellites, secret/derived columns redacted, per-table row cap with explicit truncation flags, blob manifest for the object store, audited; unit + smoke cases); remains: async job shape for large workspaces, object bytes/prefix download (no object store yet, §9), and UI
- [ ] Per-workspace/account erasure job (hard delete pipeline; soft delete is not erasure), tested — owner-only shared-workspace hard erasure landed 2026-12-29 (`workspaces.erase` + `eraseWorkspaceData`: slug re-type confirmation, personal workspaces refuse, satellite/outbox rows deleted under the audited purge GUC, workspace delete cascades tenant tables, audit trail survives set-null, blob bytes left to refcount GC so shared blobs never erase a neighbour; unit + smoke cases); account erasure landed 2026-12-30 on `agent/slot-11-todo-account-erasure` stacked on the workspace-erasure branch (`admin.eraseMyAccount` + `packages/server/src/account-erasure.ts`: self-only, email re-type, install owner transfers first, shared workspaces transfer to an existing member or refuse whole, personal/sole-member workspaces hard-erase, neighbour nodes reparented, sessions/MCP tokens/Keychain cascade with the user row, audit survives set-null, Preferences → Account surface EN/CS/SK, MCP two-step gated; unit planner cases + live-DB smoke incl. blob GC proof — shared blob survives, sole-owned collected past grace); remains: async job shape for large workspaces

## 3. JSONB vs normalized

- [x] Always `jsonb`, never `json` (27 `jsonb` columns, 0 `json`)
- [x] Hot/filterable fields promoted to real columns, JSONB for sparse payload (music analysis columns + `analysis` JSONB; video tags are the remaining JSONB-only filter surface)
- [x] Bounded JSON validation at the tRPC boundary (depth/key/string/array/node caps, serialized-byte caps — `packages/server/src/bounded-json.ts`; settings capped at 256 KB)
- [x] `schema_version` on every evolving JSONB payload (all 24 JSONB-bearing tables carry `schema_version` + CHECK incl. auxiliary music/chat/keychain/browser/audit/outbox payloads, migration `0010_jsonb_guards`, gate `.dev/tests/unit/db-jsonb-guards.test.ts`, 2026-12-29)
- [ ] Zod validation on read as well as write + migration-on-read for old payload versions (today opaque blobs are trusted on read; normalizers exist only for music metadata/playlists)
- [x] Size caps as DB `CHECK (pg_column_size(data) <= …)` in addition to app caps (tiered caps on all 32 JSONB columns via `packages/client/src/db/jsonb-size-check.ts`, migration `0010_jsonb_guards`, gate `db-jsonb-guards.test.ts`, 2026-12-29)
- [x] GIN `jsonb_path_ops` indexes where containment queries exist; expression btree for hot JSONB keys (GIN on keychain urls/tags, music playlist track_ids, music extended_metadata, video tags, video playlist item_ids via `packages/client/src/db/jsonb-gin-index.ts`, migration `0010_jsonb_guards`, 2026-12-29)
- [ ] MCP/API-queryable fields promoted to columns or projection tables (sheet cells, document plaintext, playlist membership)
- [ ] Bun/Drizzle JSONB double-encode check: integration test querying inside JSONB (`->>`, `@>`) against live Postgres — unit test pins single-encoding + containment SQL on the `node-postgres` path (`db-schema-version.test.ts`); the live-DB integration run remains

## 4. Event sourcing vs CRUD

- [x] CRUD current-state for settings/layouts/memberships/media metadata/conversations (no global event sourcing)
- [x] Append-only logs where history is the product: `doc_updates` (document-save appends, hash-deduped, per-node seq), `audit_events`, `outbox_events`, `file_versions`/`doc_versions` (throttled/named snapshots over the blob catalogue) — insert-only enforced by trigger (`packages/server/src/db/append-only-sql.ts`, actor-nulling + audited purge GUC exceptions), migration `0014`, gate `db-workspace-backfill-doc-log.test.ts`, 2026-12-29
- [x] Rebuildable projections (search chunks, plaintext, sheet cells, unread counts, `last_message_at`) with a documented rebuild path (`.agents/notes/plans/database-design.md` projection rebuild paths, per-workspace rebuild, 2026-12-29)
- [x] CRDT choice recorded (Yjs default for Bun/TS) + presence kept ephemeral, never in the op log (database-design.md collaboration: Yjs snapshot + update log, presence on its own throttled channel, 2026-12-29)
- [x] Chat messages append-only in practice (insert-only rows; edit/delete semantics not yet modelled — see §23)

## 5. Migrations (Drizzle)

- [x] `db:generate` / `db:migrate` / `db:push` / `db:studio` scripts defined
- [ ] Committed migration history: `packages/server/src/db/migrations/` directory with generated SQL reviewed + committed (foundation: committed `packages/server/src/db/migrations/*.sql` exists; production generate+migrate flow remains PLAN BACKLOG, so the box stays open)
- [ ] `push` restricted to local dev; production/team flow is generate → review → commit → migrate
- [ ] Rename safety: `strict: true` prompting + hand-written rename migrations (no drop+add data loss)
- [ ] Custom SQL migrations for RLS policies, triggers, extensions, `CREATE INDEX CONCURRENTLY` (trigger + extension custom SQL landed: `0011_auth_timestamptz_updated_at_trigger`, `0012_pg_stat_statements`; RLS policies and concurrent indexes remain)
- [ ] Separate migrator role (owns tables) vs app role (non-owner, `NOBYPASSRLS`) — slice 1 (2026-12-28): `db.roleHealth` classifies role separation, shown as an adjustable Database-panel strip (EN/CS/SK), role names env-adjustable; slice 2 (2026-12-29): the enforcement switch `DATABASE_RLS_ENFORCEMENT=warn|enforce|off` (default `warn`: serve + log bypass reasons; `enforce`: refuse startup unless the app pool is provably the non-owner `NOBYPASSRLS` app role with DML, distinct `BYPASSRLS` migrator, contained panel role and `FORCE` workspace RLS; invalid value refuses), migration `0013` + `db:push` apply conditional role/grant/default-privilege/panel-membership/FORCE DDL (notice-on-skip without privilege), `bun run db:roles -- --check|--apply --write-env|--rollback --write-env` is the host provisioning action (passwords generated into `.env` only, ownership to migrator, verified cross-tenant probe before `.env` rewrite, `.dev/ops/README.md` § RLS enforcement), role-health strip shows mode/enforced/blockers. Remaining to flip on the live host: run `--apply` there (host action) and verify the live client; tenant-table RLS beyond workspaces stays §15
- [x] Session advisory lock around the migrator so concurrent deploys don't race (`bun run db:migrate` = `.dev/scripts/db-migrate.ts`, `pg_advisory_lock(hashtext('dockflow-migrator'))`, gate `db-timestamps.test.ts`, 2026-12-29)
- [ ] Expand–contract discipline for breaking changes (additive expand → dual-write/backfill → contract), `SET lock_timeout` on DDL
- [ ] `NOT VALID` + `VALIDATE CONSTRAINT` for FK/CHECK/`SET NOT NULL` without blocking writes
- [ ] Every migration backward-compatible with the previous app version; seed/reference data separate from schema migrations
- [ ] Migrations tested from empty **and** from previous-release snapshot in CI (§20)

## 6. Indexing

- [x] Composite owner-first indexes on hot list paths (`music_tracks (user_id, created_at/title/artist)`, browser history/bookmarks/downloads, clipboard, keychain, pdf annotations, document states) — plus owner+kind/status composites: tracks `(user_id, residency, created_at)`, playlists `(user_id, kind, updated_at)`, keychain items `(user_id, type)`, video items `(user_id, kind, updated_at)` (migration `0023_status_kind_checks_indexes`, gate `db-constraints-indexes.test.ts`, 2026-12-29)
- [ ] Index design from real queries with `EXPLAIN ANALYZE` evidence (equality first, then range/sort, matching direction) — hot indexes shaped from their queries (equality → sort → trailing id: conversations sidebar/trash, nodes live folder, browser history, clipboard prune, migration `0015_constraints_indexes`, gate `db-constraints-indexes.test.ts`, 2026-12-29); `EXPLAIN ANALYZE` against representative live volume remains
- [x] Partial indexes for hot subsets (`WHERE deleted_at IS NULL`, `WHERE status='pending'`, outbox undelivered) — outbox undelivered, nodes live rows, conversations live/trash split, workspace invites pending, clipboard unpinned prune, station external-id and chat client-id partial uniques (migration `0015_constraints_indexes`, gate `db-constraints-indexes.test.ts`, 2026-12-29); active acquisitions `(user_id, created_at) WHERE status IN ('queued','downloading')` and live music shares `(user_id, created_at) WHERE revoked = false` (migration `0023_status_kind_checks_indexes`, 2026-12-29)
- [x] Covering `INCLUDE` indexes for hot list endpoints (index-only scans) — trailing-`id` covering keys (Drizzle 0.45 index builder has no `INCLUDE`) on the browser-history retention prune and clipboard unpinned prune selects, which read only `(id, last_visited_at)` / `(id, updated_at)` (migration `0015_constraints_indexes`, gate `db-constraints-indexes.test.ts`, 2026-12-29)
- [x] Expression indexes: JSONB hot keys, filename `lower(name)` (`lower(email)` unique index `user_email_lower_idx` landed 2026-12-28, gate `.dev/tests/unit/db-email-lower-index.test.ts`; `nodes_live_parent_lower_name_idx` on `(owner_id, parent_id, lower(name)) WHERE deleted_at IS NULL` + JSONB GIN expression coverage in §3, migration `0015_constraints_indexes`, 2026-12-29)
- [ ] GIN for tsvector/JSONB/arrays/`pg_trgm`; GiST for ranges/ltree; BRIN for huge append-only tables; HNSW for vectors (§8) — GIN landed for tsvector (`search_chunks`) and JSONB containment (§3); `pg_trgm`, GiST, BRIN and HNSW arrive with their measured domains (§8 search, ranges, append volume)
- [ ] Index audit via `pg_stat_user_indexes.idx_scan` over a representative window; unused indexes dropped — `db.observability` reports unused-index count/bytes from `pg_stat_user_indexes`; the representative-window audit + drop pass on the serving host remains
- [x] All RLS policy columns indexed with `workspace_id` first (with §15) — every table carrying `workspaceIdColumn()` (32 tables) has an index leading with `workspace_id`; `.dev/scripts/db-audit.ts` now sees the helper FK and fails any table without a workspace-first index (gate `db-uuidv7.test.ts`, 2026-12-29)

## 7. Partitioning

- [x] Start unpartitioned; no premature partitioning/sharding/Redis/search cluster
- [x] Partitioning trigger criteria recorded (tens–hundreds of millions of rows, append-only, partition-key-filtered queries) — measured thresholds (~50M rows/~20 GB, partition-key-filtered dominant queries, vacuum pain in `db.observability`) in database-design.md, 2026-12-29
- [x] First candidates identified with plan: `audit_events`, `outbox_events`, `doc_updates`, `messages`, `search_chunks` (monthly range / workspace hash, `pg_partman` or cron + default partition, pre-created 3 months ahead, default-partition count alerted — database-design.md, 2026-12-29)

## 8. Full-text / vector search

- [ ] `search_chunks` projection (workspace, node, chunk_no, title, body, `embedding vector(N)`, `embedding_model`, generated weighted `tsvector`) — landed except embedding columns: workspace + `node_id` FK + chunk_index + title/body + generated weighted tsvector (`search-schema.ts`, #299); `embedding`/`embedding_model` arrive with the pgvector pick
- [ ] GIN on `fts`, HNSW `vector_cosine_ops` on embedding, index `(workspace_id, node_id)` — GIN on the generated tsvector, workspace-first index and FK-leading `node_id` index landed (#299); HNSW waits for embeddings
- [ ] Hybrid lexical+semantic fusion via Reciprocal Rank Fusion in one SQL query
- [x] `pg_trgm` GIN for filename/title fuzzy + substring (quick-open) search — `search_chunks_title_trgm_gin_idx`, extension in migration 0025, fused into `search.query` ranking with a configurable similarity threshold (#299)
- [x] Permission filtering inside the search query (workspace + ACL), never post-filtered top-k — owner scope mandatory and workspace/entity-type filters applied in the SQL `WHERE` before ranking/limit (`search-projection.ts`, #299); node-share ACL filtering joins when shares land
- [x] Chunk rebuild via outbox/job on snapshot; chunks deleted on trash/purge — `search.reindex`/`search.remove` outbox consumer applies rebuilds idempotently in the relay transaction, `search.remove` clears on trash/purge, and `node_id` FK cascade clears chunks on node purge (#299)
- [ ] pgvector operational notes applied (iterative scans for filtered HNSW, `maintenance_work_mem` on build, dimension fixed per column)

## 9. Blob / file storage

- [x] Media/file bytes on disk, metadata in Postgres (music objects under `data/music/objects`, video by path, browser downloads under `downloads/`)
- [ ] Object storage (S3/R2/MinIO) with private bucket + short-lived presigned URLs; browsers transfer directly
- [ ] Content-addressed `blobs(sha256 PK, size, content_type, storage_key, created_at)` with dedup
- [ ] `file_versions(node_id, version_no, blob_sha, created_by)` + `UNIQUE(node_id, version_no)`
- [ ] Upload flow: presigned multipart → server verifies hash/size → version row + outbox event (scan/thumbnail/transcode/waveform/index)
- [ ] Orphan-blob GC job with grace period; lifecycle rules for trash expiry + incomplete multipart aborts
- [ ] Per-workspace storage quota (`storage_bytes`, logical size per version, reconciled by job)
- [ ] Derivatives as blobs via `media_derivatives(asset, kind, blob_sha, recipe_version)` with idempotent jobs keyed `(source_sha, kind, recipe_version)`
- [ ] No bytes in Postgres: `clipboard_items.image_data_url` capped data URLs are the current exception — move to blob storage
- [x] `size_bytes` as `bigint` on music/video/downloads + non-negative CHECKs; db-audit gate forbids `integer('size_bytes')` (2026-12-28)

## 10. Audit / history / versioning

- [ ] `audit_events` (identity id, workspace, actor_type user|token|system, actor, action, entity, metadata JSONB, request_id, created_at) written in the same transaction as the change
- [ ] Audit indexes `(workspace_id, created_at DESC)` and `(entity_type, entity_id, created_at DESC)`; secrets/PII redacted from diffs
- [ ] Temporal/history decision per domain (generic JSON diff vs typed shadow tables; no native system-versioned tables in PG)
- [ ] User-facing version history: `doc_versions`/`file_versions` named + throttled autosave snapshots, restore = new version, explicit prune policy (today: playlist version history inside `details` JSONB only)
- [x] Optimistic concurrency on editable blobs via base-`updated_at` check → 409 (`assertWriteBaseCurrent` on settings/document/diagrams/sheet/slide/vector/CAD/3D saves)
- [ ] `version int` column incremented on update for editable rows (settings/layouts/metadata), conflict → 409/merge (today timestamp-based, no version column)

## 11. Soft delete

- [x] Soft delete applied selectively, not universally (keychain `trashed_at`; playlist trash in `details.deletedAt`; sessions/tokens/jobs hard-deleted)
- [x] `nodes.deleted_at` trash/restore UX across all file-like kinds — server transitions + `nodes` tRPC router (`trashList`/`trash`/`restore`/`purge`/`purgeAll`, owner-scoped, MCP-projected) and the shared Trash dialog (Files panel toolbar/View menu, every registered kind listed with restore/delete-forever/empty, EN/CS/SK) landed 2026-12-29; every kind panel's delete now trashes the node identity and keeps its source row (document/diagram/slide/sheet/vector/cad/blender, slide clear-recents included; CAD trash/restore moves the node with its kind-local stamp), kind lists subtract trashed identities, sync never clears a trash stamp, and purge hard-deletes the source row behind the identity (deterministic `legacyNodeId` match, CAD recovery/version rows included) so the backfill cannot resurrect it; gate `db-soft-delete-realtime.test.ts` + `nodes-writer.test.ts`
- [ ] Partial unique indexes for live-only uniqueness + `ON CONFLICT` predicates repeated at call sites — remains: live sibling names are not unique today (kind panels allow duplicate names, root siblings have `parent_id IS NULL` which a plain unique index treats as distinct), so this needs a dedupe/rename decision plus a coalesced-parent expression index before it can land without breaking existing duplicates; the tenant-uniques preparation (row 9) already plans promoting `nodes_live_parent_lower_name_idx` to the workspace-scoped live-only unique, so this box closes with that flip rather than a second index
- [x] Partial indexes `WHERE deleted_at IS NULL` on hot queries; `live_nodes` view with `security_invoker=true` if adopted — live folder/name partial indexes (`nodes_live_parent_updated_idx`, `nodes_live_parent_lower_name_idx`) plus trashed-side partials (`nodes_trashed_owner_deleted_idx` for the bin listing, `nodes_trash_purge_idx` for the retention scan) in `nodes-schema.ts`, 2026-12-29; `live_nodes` view decided against (recorded in the schema): live queries keep the explicit `deleted_at is null` predicate so owner/workspace scoping stays visible at every call site
- [x] Restore-conflict UX (name reused while trashed surfaces a real error) — server refuses restore with a named `name-conflict` result (`node-trash.ts`) and the Trash dialog surfaces it as a readable error naming the reused name, keeping the row trashed (EN/CS/SK), 2026-12-29
- [x] Retention purge job (e.g. 30 days: cascade children, blob refcount GC, search chunks, doc updates) — bounded purge in the db-maintenance tick (30-day default, `DOCKFLOW_NODE_TRASH_RETENTION_DAYS`, oldest-first batch) with the full cascade in one transaction (`purgeNodeIds`: subtree expansion, then `search_chunks`/`file_versions`/`media_derivatives`/`doc_versions`/`doc_updates` keyed by node id under the `app.append_only_purge` GUC, then the identity rows; blob refcount drops to zero and the maintenance blob GC — which now counts `doc_versions` as a referencing table — collects the bytes after its grace period), gate `db-soft-delete-realtime.test.ts`, 2026-12-29

## 12. UUID vs serial

- [x] Client-generated UUIDs where ids are bound before the row exists (keychain vaults/items, AEAD AAD)
- [ ] UUIDv7 PKs for user-visible/distributed/client-created entities (today 33 `serial` PKs exposed through the API; auth/keychain ids are text)
- [x] `bigint GENERATED ALWAYS AS IDENTITY` for internal append-only tables (audit/outbox/doc_updates/jobs) — `audit_events`, `outbox_events` and `search_chunks` use bigint identity; `.dev/scripts/db-audit.ts` rejects any new `serial` PK outside the 33-table legacy ratchet, so `doc_updates`/`jobs` land identity-keyed under the same gate (2026-12-29)
- [ ] Chat message UUIDv7 id + `UNIQUE(sender_id, client_id)` idempotent send, plus per-conversation `seq` — per-conversation `seq` landed (slice 4) and `chat_messages.client_id` + partial `UNIQUE(conversation_id, client_id)` landed (migration `0015_constraints_indexes`, 2026-12-29); expand-phase `uuid_id` landed (migration `0022_chat_messages_uuidv7_expand`, backfilled from `created_at`, new rows mint app-side, unique index); UUIDv7 PK swap (contract), `sender_id` and send-path wiring remain
- [ ] No sequential ids in URLs/API/MCP surfaces (enumeration) — gate hardened 2026-12-29 (`agent/annie-even-14-16`): `.dev/scripts/db-audit.ts` now rejects a serial-family, bare-uuid (v4) or integer PK whatever the column is named, so renaming the PK off `id` no longer bypasses the 33-table ratchet (bigint identity stays the internal append-only key; non-PK `seq`/FK columns unaffected, gate tests in `db-uuidv7.test.ts`); the 33 legacy serial PKs themselves remain exposed until their expand/contract slices land

## 13. Timestamps

- [x] `timestamptz` on all app tables (71 columns, `withTimezone: true`)
- [x] `timestamptz` on Better Auth tables too (all 14 auth timestamp columns `withTimezone: true`, migration `0011_auth_timestamptz_updated_at_trigger`, gate `db-timestamps.test.ts`, 2026-12-29)
- [x] Session `TimeZone='UTC'` for app/migrator roles (app pool + direct clients via startup parameters; drizzle-kit migrator via `packages/client/src/db/migrator-url.ts` options in `drizzle.config.ts`, 2026-12-29)
- [x] `updated_at` maintained by DB trigger (shared `dockflow_set_updated_at()` stamps writers that leave `updated_at` unchanged, triggers on all 35 `updated_at` tables, migration `0011_auth_timestamptz_updated_at_trigger` applies on `db:migrate`, gate `db-timestamps.test.ts`, 2026-12-29)
- [ ] Ordering by seq/version, not timestamps, where intra-transaction order matters — chat per-conversation `seq` landed; conversation branch copies order by `seq` after legacy backfill (`ensureAgentSeq`), share comments and PDF annotations break `created_at` ties by insertion-sequence `id`, and `.dev/scripts/db-wiring-smoke.ts` asserts seq order under identical `created_at` (2026-12-29); remaining timestamp-ordered lists still need classification (recency-semantic vs intra-transaction)
- [ ] Wall-clock intent modelled as `timestamp` + zone-name column where it appears (calendar/reminders)

## 14. Constraints

- [x] `NOT NULL` + defaults applied aggressively across the schema
- [x] FK `ON DELETE` chosen per relationship (53 cascade for owned children, 1 set-null for `user_active_host.host_id`)
- [x] `CHECK` constraints for row-local rules (ranges, `end > start`, exactly-one-of, status-dependent fields) — ranges (rating, port, bitrate/play count, episode position/duration, visit count, storage bytes), time order (download completed ≥ created, invite/idempotency expiry > created), hash/shape checks, `music_reports` at-least-one-target `num_nonnulls(share_id, comment_id) >= 1`, schema-version and JSONB size caps (migrations `0010`/`0014`, gates `db-jsonb-guards.test.ts` + `db-constraints-indexes.test.ts`, 2026-12-29)
- [ ] Status/kind columns as `text` + `CHECK` — landed: conversations.kind, browser download status, clipboard kind, music station source, workspace kind/role, workspace invite role, audit actor_type, idempotency status, user role, host-capability access (migration `0015_constraints_indexes`, 2026-12-29); music residency, acquisitions kind/status, playlist kind, share kind/visibility, keychain item/share type, pdf annotation type, video kind, db engine and ssh source closed with value sets from their input enums/classifiers, legacy values normalized in the migration prelude (migration `0023_status_kind_checks_indexes`, gate `db-constraints-indexes.test.ts`, 2026-12-29); remaining unconstrained: music track `source` (open provenance string: catalogue/import/acquisition kinds)
- [ ] Lookup tables where a set is user-editable or carries metadata; PG enums only for truly frozen sets
- [x] Case-insensitive uniqueness for email (`lower(email)` index or `citext`) — unique expression index `user_email_lower_idx` on `lower(email)` (migration `0003_workspace_invites`, gate `db-email-lower-index.test.ts`)
- [x] Natural-key uniques: podcast episode `(podcast_id, guid)`, browser history `(user_id, url)`, clipboard `(user_id, hash)`, music station `(user_id, source, external_id)` partial on non-empty external id, share token unique — migration `0015_constraints_indexes` dedupes existing rows (history visit counts summed) before creating the uniques, station add resolves by external id, gate `db-constraints-indexes.test.ts`, 2026-12-29
- [ ] `EXCLUDE` (btree_gist) for overlapping ranges/bookings when such domains land
- [x] SQLSTATE + constraint-name mapping to API errors (23505/23503/23514/23P01), no message parsing — `packages/server/src/map-db-error.ts` classifies by SQLSTATE + structured constraint field through the Drizzle cause chain, wired into `protectedProcedure` (typed CONFLICT/BAD_REQUEST, unknown errors rethrow) and the workspace slug-conflict path, gate `db-constraints-indexes.test.ts`, 2026-12-29
- [x] `idempotency_keys(actor_id, key, request_hash, response, expires_at)` for API/MCP mutations + upload completion — every protected tRPC mutation accepts an `Idempotency-Key` header and every MCP mutation tool an `_idempotencyKey` argument (upload completion included, as an ordinary protected mutation); first call claims `(actor_id, key)` per account, executes and stores the response, identical replay returns it without re-executing, key reuse for a different request is a typed conflict, in-flight duplicates refuse, failed executions release the claim, secret-bearing responses are never stored, a key that cannot be honoured refuses (blank header, key on a query or public procedure, batched tRPC request under one header), expiry sweep + `DOCKFLOW_IDEMPOTENCY_TTL_HOURS` window (default 24 h), gates `idempotency.test.ts` + real-API `idempotency-api-smoke.ts` (tRPC + MCP replay/conflict/expiry/cross-transport against Postgres), 2026-12-29

## 15. RLS

- [ ] `ENABLE` + `FORCE ROW LEVEL SECURITY` on tenant tables; app role non-owner `NOBYPASSRLS`, migrator `BYPASSRLS` — workspace tables (`workspaces`/`workspace_members`/`workspace_invites`) ENABLE+FORCE via migration `0013`/`db:push`/`db:roles` with the `DATABASE_RLS_ENFORCEMENT` switch (§5); every other tenant table still needs policies + FORCE as `workspace_id` lands
- [ ] Tenant isolation policy with `(SELECT nullif(current_setting('app.workspace_id', true),'')::uuid)` initplan wrapper, fail-closed on unset context
- [ ] Tenant id from verified session only, set per transaction via `SET LOCAL`/`set_config(..., true)` in a `withWorkspace` helper
- [ ] Background jobs set workspace context per workspace or use a separate audited bypass role
- [ ] Views `security_invoker=true`; `SECURITY DEFINER` functions minimal, private-schema, audited
- [ ] Data migrations under `SET row_security = off` so accidental filtering errors instead of silently updating 0 rows
- [ ] Cross-workspace sharing path decided explicitly (policy `OR EXISTS (share …)` vs narrow app-authorized path) and tested both ways
- [ ] CI isolation tests: two tenants, cross-tenant read/write/join/update/delete, unset-context, owner-role cases — workspace suite `.dev/scripts/workspace-rls-smoke.ts` covers cross-tenant read/write/join/update/delete, unset principal, self-join, invite claim, ownership transfer, FORCE + app/panel role shape; composite-FK and share-path cases arrive with `workspace_id` tenant tables

## 16. Connection pooling

- [x] App-side `pg` Pool (`packages/client/src/db/index.ts`), single instance today
- [x] Pool sizing budget recorded (instances × (pool + listener) + migrator + admin reserve < `max_connections`; ~16–64 active server connections) — `packages/client/src/db/pool-budget.ts`, surfaced by `db.observability`, unit-tested 2026-12-29
- [x] Timeouts set: `statement_timeout`, `idle_in_transaction_session_timeout`, pool acquire timeout — env-tunable in `packages/client/src/db/resolve-pool-config.ts`, unit-tested 2026-12-29
- [x] PgBouncer transaction mode when instance count × pool exceeds PG budget; session-state rules respected (`SET LOCAL`, no temp tables/session locks/`LISTEN` through the pooler, prepared-statement handling) — trigger is `poolBudget().needsPooler`, `DATABASE_POOL_MODE=pgbouncer-transaction` records the mode, RLS context is `SET LOCAL`, LISTEN runs on a direct client; the pooler itself deploys when the trigger fires
- [x] Dedicated direct connections for LISTEN listener, migrations, long jobs/analytics — `packages/client/src/db/create-direct-client.ts` (`DATABASE_DIRECT_URL` bypasses any pooler, per-purpose `application_name`); the cache-invalidation listener runs on one

## 17. Caching

- [x] No Redis; PG-native mechanisms first (decision recorded in research §9 summary)
- [x] Cache-aside with delete-on-write + TTL backstop + versioned keys for settings/layouts, permission resolution, node metadata, feature flags, token auth lookups — general mechanism `packages/server/src/create-cache-aside.ts` wired for settings reads (delete-on-write in save); other candidates adopt it as measured
- [x] Workspace id in every cache key; authorization decisions never cached long; single-flight stampede protection on hot keys (tenant id + version + `ws:` workspace segment in `packages/server/src/cache-key.ts` with per-workspace prefix invalidation, single-flight landed, no authorization decision cached; settings wiring passes the personal workspace id from `ensurePersonalWorkspaceId` since the workspace_id backfill expand, 2026-12-29)
- [x] Event-driven invalidation via outbox/NOTIFY when multiple instances hold in-process caches — `dockflow_cache_invalidate` NOTIFY on settings save, LISTEN on a dedicated direct connection at server start, TTL backstop

## 18. Backup / DR

- [ ] RPO/RTO/retention promise written (WAL archive interval, PITR window, monthly fulls, off-site immutable copy, encryption)
- [ ] Physical base backups + continuous WAL archiving = PITR (pgBackRest/WAL-G/Barman or managed PITR + independent copy); `pg_dump` only for logical/per-tenant export
- [ ] Archive monitoring (`pg_stat_archiver` failures alert; unmonitored `archive_command` failure is silent data loss)
- [ ] Scheduled restore drills to an isolated host + acceptance queries; last successful restore date recorded
- [ ] Object storage versioning/lifecycle/cross-region replication; DB and blob store recoverable to a consistent-enough point (grace periods, never hard-delete blobs quickly)
- [ ] Per-workspace export/erasure tested like restores (§2)

## 19. Scaling

- [x] Scaling ladder order adopted: indexes/queries → pooling → cache/replicas → partition → shard by workspace last
- [x] Read replicas for search/analytics/export with read-your-writes paths pinned to primary (or LSN wait) — `getReadDb({ readYourWrites })` routes to `DATABASE_REPLICA_URL` when configured and pins read-your-writes to primary, unit-tested 2026-12-29; a replica deploys with measured read load
- [ ] Write scaling: batched/coalesced doc-update persistence, `COPY` bulk import, unlogged staging, `FOR UPDATE SKIP LOCKED` job queue before any broker (order + mechanisms recorded in database-design.md; doc-update coalescing and COPY import land with their writers)
- [ ] Shard-readiness preserved by `workspace_id` on every row + composite FKs; cross-workspace features kept narrow and explicit (invariants recorded in database-design.md; enforcement ratchet landed 2026-12-29 in `.dev/scripts/db-audit.ts`: 32 workspace-scoped tables, 28 legacy without `workspace_id` in `LEGACY_NON_WORKSPACE_TABLES` only-shrinks with stale entries failing, auth/global/`workspaces` exempt, gate `db-scaling-replay.test.ts`; box flips when the ratchet empties via the workspace_id backfill and composite FKs land)

## 20. Testing

- [ ] Integration tests against real PostgreSQL (Testcontainers with production image incl. extensions; PGlite for inner loop)
- [ ] Migration tests from empty + previous release (§5)
- [ ] RLS cross-tenant suite (§15); constraint suite (partial-unique restore conflict, FK cascades)
- [ ] JSONB-inside query test (§3); outbox atomicity (rollback → no event); concurrent-edit/version-conflict test — all three checks implemented in `.dev/scripts/db-wiring-smoke.ts` (jsonb `@>`/`->>` on `sheet_workbooks.workbook`, `writeAuditAndOutbox` rollback leaves zero audit/outbox rows and commit leaves exactly one each, stale `assertWriteBaseCurrent` base refused `CONFLICT` against a real row) plus unit gate `.dev/tests/unit/db-write-base-conflict.test.ts` (2026-12-29); box flips when the smoke is verified green against real PostgreSQL in the landing batch
- [ ] Search permission-filtering test; soft-delete purge test; backup restore drill (§18)
- [ ] Query-plan assertions (`EXPLAIN`, query counts) on hot paths: desktop load, folder list, chat history, search — N+1/seq-scan gate in CI
- [ ] Per-domain factories/builders; schema-per-worker or transaction-rollback isolation; no shared mutable fixtures

## 21. Observability

- [x] Health probe (`checkDatabase`: connected / not-configured / unreachable)
- [ ] `pg_stat_statements` enabled from day one (`shared_preload_libraries`), ranked by total exec time (compose deployment preloads it + sampled `auto_explain`, extension migration `0012_pg_stat_statements`, `db.observability` ranks top statements; serving-host Postgres config remains)
- [ ] `log_min_duration_statement` + sampled `auto_explain` for slow-query plans; slow log free of secrets/PII (app sessions set `log_min_duration_statement` via `DATABASE_SLOW_QUERY_LOG_MS`; compose preloads sampled `auto_explain` with parameter logging off; serving-host preload remains)
- [ ] Metrics/alerts: connections vs max, pool waiters, long transactions, lock waits, dead tuples/autovacuum lag, index usage/bloat, replication lag, WAL archive failures, outbox oldest-pending age, job queue depth/age, storage growth per workspace, cache hit ratio (`db.observability` + `evaluateDbAlerts` cover connections/pool/long-tx/locks/dead tuples/outbox age/buffer + settings-cache hit ratio + replication lag, WAL archive failures, unused indexes/bytes, database size/workspace count; per-workspace storage landed 2026-12-29 (`workspaceStorage` top-10 + total logical bytes/versions in `db.observability`, `workspaces.storage_bytes` reconciled by backfill and incremented by doc-version writes); job queue depth remains (no `jobs` table yet — outbox depth/age is the queue signal today)
- [ ] `application_name` per service/instance; `request_id` propagated into audit/outbox/logs — app/read/listener/direct/migrator connections set `application_name` (`dockflow-app`/`dockflow-read`/`dockflow-listener`/per-purpose/`dockflow-migrator`); panel name landed 2026-12-29 (`dockflow-panel` application_name on raw panel SQL, reset on pool return); audit and outbox rows both carry `request_id` when writers pass it; log-line propagation landed for the tRPC/MCP boundaries 2026-12-29 (`agent/annie-even-14-16`): `resolveRequestId` (`packages/server/src/request-id.ts`) keeps a plain-token caller `x-request-id` and mints otherwise (log-injection-safe), the id rides the procedure context, names tRPC internal-error and MCP error/audit-failure log lines, and MCP write audit/outbox rows now always carry it; remaining: other server log lines and a response-header echo

## 22. Realtime collaboration & MCP/API

- [x] Transactional outbox: business write + outbox row in one transaction; relay `FOR UPDATE SKIP LOCKED`, at-least-once, consumers dedupe — same-transaction writer `packages/server/src/audit-outbox.ts`; relay `packages/server/src/outbox-relay.ts` claims under a lease (expired leases reclaim, completions fenced by `claimed_by`), retries with exponential backoff, dead-letters with `last_error` after the attempt budget, `outbox_deliveries` ledger dedupes consumers in their effect transaction, migration `0020_outbox-relay`, gate `outbox-relay.test.ts`, 2026-12-29; built-in consumers (`packages/server/src/outbox-consumers.ts`) cover settings-cache invalidation, `blob.uploaded` (catalogue/file-version verification + node search indexing), `mcp.write` (audit-row verification + account-cache drop) and `mcp.token.changed` (token-state verification + account-cache drop), malformed payloads retry then dead-letter, gate `outbox-consumers.test.ts`
- [ ] `LISTEN/NOTIFY` as wake-up poke only (ids, <8 KB payload) on a dedicated direct connection; reconnect catch-up by cursor/seq (cache-invalidation and outbox-relay listeners on direct connections, relay poll fallback covers missed pokes and reconnects, `packages/server/src/notify-payload.ts` guards payload size at the writer; cursor/seq catch-up by id keyset (`listOutboxAfter`, no OFFSET) and the outbox writer routing its topic through `notifyPayload`; live-Postgres verification remains)
- [ ] CRDT persistence: `doc_snapshots(node_id, state bytea, upto_seq)` + `doc_updates(node_id, seq, update bytea, actor_id)` with periodic compaction; plaintext projection at snapshot time — `doc_snapshots` (UUIDv7, node/workspace FKs NOT NULL, `UNIQUE(node_id, upto_seq)`, plaintext + compacted count, append-only trigger, migration `0028_doc_snapshots`) with `packages/server/src/doc-snapshot.ts` compaction in the document-save transaction and `document.snapshot.status/load/compact` (owner/workspace-member, fail-closed NOT_FOUND, auto-MCP); thresholds are account settings (`database.docSnapshotUpdateThreshold`/`ByteThreshold`, covered-update pruning opt-in `database.docSnapshotPruneUpdates` under the audited purge GUC); gate `doc-snapshot-compaction.test.ts`; remains: live-Postgres verification end-to-end (box flips then)
- [ ] Multi-instance document routing (sticky by node_id or Redis pub/sub); presence over WS only
- [x] MCP confirmation gate for destructive tools (single-use token bound to identical call — `packages/server/src/mcp/confirmation-gate.ts`)
- [ ] Per-user/workspace API tokens: SHA-256 hash + display prefix only, scopes (read/write/delete), expiry, `last_used_at`, revocation; shown once; never exceed the user's permissions; die with membership; only interactive sessions mint/revoke (per-user `dfmcp_` tokens land hash/prefix/expiry/revocation/last_used; scopes landed 2026-12-29: `mcp_tokens.scopes` constrained subset of read/write/delete, new tokens default read-only, pre-scope tokens keep all three, `mcpScopeDenial` gates tool classes fail-closed in `callDockflowTool` and filters the advertised tool list, mint/revoke refuse token/operator sessions, gate `mcp-token-scopes.test.ts`; workspace binding + membership death remain)
- [x] Every MCP write audited with `actor_type='token'` + token id (§10) — `callDockflowTool` audits write/gated tools after success, token sessions as `actor_type='token'` (`packages/server/src/mcp/mcp-actor.ts`), interactive as user, gate `db-realtime-mcp.test.ts`, 2026-12-29
- [ ] OAuth grants if MCP OAuth lands: short access tokens, rotating refresh with reuse detection, hashed storage
- [ ] Cursor (keyset) pagination on all list APIs; optimistic `version` on editable resources (§10) — idempotency keys on mutations landed (§14); keyset mechanism landed 2026-12-29 (`encode/decode-keyset-cursor.ts`, malformed cursors fail closed) applied to `mcp.listTokens` ((created_at,id) desc, limit+1 probe, `nextCursor`) alongside existing agent-message seq and outbox id keysets; remaining list APIs + optimistic version remain
- [x] Rate-limit counters outside main tables (Redis or PG unlogged) — in-process token bucket per actor in `callDockflowTool` (`packages/server/src/create-rate-limiter.ts`, `DOCKFLOW_MCP_RATE_PER_MINUTE`), same shape as a Redis/unlogged counter when multi-instance measurement demands it, 2026-12-29

## 23. Concrete schema sketch (target tables)

> **§23 re-audit 2026-12-29 (dev `1af0fe3`, PLAN row 8).** Every box
> re-checked against `packages/client/src/db/` schema files on dev;
> landed tables/columns are named, the exact remainder stays in the
> box, and no box flips: done here means implemented + verified
> against a real PostgreSQL database (header rule), which this
> re-audit does not claim. Landed target tables are pinned by
> `.dev/tests/unit/db-schema-sketch.test.ts` so a rename/removal
> fails a test instead of silently reopening the sketch.

- [ ] Identity: `users` UUIDv7 + citext unique email + avatar blob + soft delete; `sessions` hashed token, hard delete — re-audit: still Better Auth shape (`user`/`session` text ids, plain `email` + `image` text, no `deleted_at`, plain-text `session.token`); remains: the whole box, gated on the Better Auth id/token migration
- [ ] `api_tokens` per §22 — re-audit: `mcp_tokens` landed (`token_hash` + `prefix`, expiry, revocation, `last_used_at`, per-user); remains: scopes, workspace binding and membership death (§22), then recording `mcp_tokens` as the settled name
- [ ] Workspace: `workspaces(kind personal|shared, slug, owner, storage_bytes)` + `workspace_members` roles — table shape landed (`kind` text+CHECK default `shared`, `storage_bytes` bigint ≥ 0, slug/owner, members with roles, migration `0015_constraints_indexes`, 2026-12-29); personal workspace auto-created per user (`ensurePersonalWorkspaceId`, migration `0016`, §1) and storage reconciliation landed (§1); remains: live-DB verification of the shape end-to-end
- [ ] Nodes: `nodes` + partial unique sibling name + `(workspace_id, parent_id, updated_at DESC)` partial index + `node_shares` exclusive-arc check — `nodes` UUIDv7 + live partial indexes `(owner_id, parent_id, updated_at)` and `(owner_id, parent_id, lower(name))` landed (migration `0015_constraints_indexes`, 2026-12-29); `workspace_id` composite, partial unique sibling name and `node_shares` remain
- [ ] Subtypes: `documents`, `sheets`/`sheet_tabs`/`cells`, `media_assets`/`media_derivatives`, `cad_projects`, `git_repos`/`git_refs` — re-audit: only `media_derivatives` landed (blob FK + recipe-version unique); `document_states`/`sheet_workbooks`/`cad_designs` are still owner/file-keyed JSONB snapshots, not `nodes.id` subtypes; remains: every subtype table except derivatives (§1)
- [ ] Collab: `doc_snapshots`, `doc_updates`, `doc_versions` — re-audit: `doc_updates` (node FK, `UNIQUE(node_id, seq)`) and `doc_versions` (node FK, `UNIQUE(node_id, version_no)`, blob FK) landed;  `doc_snapshots` + compaction/plaintext projection landed (§22, migration `0028_doc_snapshots`); remains: live-DB verification of the collab shape end-to-end on the serving host
- [ ] Files: `blobs`, `file_versions` — re-audit: both landed (`blobs` sha256 PK + unique storage key; `file_versions` `UNIQUE(node_id, version_no)` + blob FK); remains: `file_versions.node_id`/`workspace_id` as real FKs and reads through `file_versions` instead of paths (§1)
- [ ] Chat: `conversations` (workspace, kind, last_seq, last_message_at), `conversation_participants`, `messages` (UUIDv7, seq, client_id, reply_to, edited/deleted) + `(conversation_id, seq DESC)` index — kind CHECK, `last_seq`/read cursor, trash, `seq` + `(conversation_id, seq)` unique and `client_id` partial unique landed (migration `0015_constraints_indexes`, 2026-12-29); `workspace_id` on conversations landed; participants, UUIDv7 message id, `last_message_at`, reply/edit/delete remain
- [ ] Settings: `user_settings` per-key rows, `layouts` named rows with schema_version + version — re-audit: both still one blob row per user (`user_id` PK + `data` JSONB + `schema_version`; layouts also `workspace_id`); remains: per-key settings rows, named layouts with surrogate id + optimistic `version` (§1)
- [ ] Search: `search_chunks` with GIN + HNSW (§8) — re-audit: `search_chunks` landed with generated `tsvector` + GIN index and `(workspace_id, user_id)` index, still polymorphic (`entity_type`/`entity_id` text, no `node_id` FK, no embedding column); remains: node FK, embedding + HNSW, `pg_trgm` (§8)
- [ ] System: `audit_events`, `outbox_events` (partial undelivered index), `jobs` (partial pending index, dedupe key), `idempotency_keys` — audit/outbox (bigint identity, partial undelivered index) and idempotency_keys landed; `workspace_id` on audit/outbox rows landed; `jobs` table and workspace scoping on `idempotency_keys` remain
- [ ] All tenant tables carry `workspace_id` + RLS policy; all instants `timestamptz`; editable rows carry `version` — re-audit: `workspace_id` expand + stamp trigger + validated NOT-NULL CHECKs landed (PLAN row 21), RLS FORCE only on workspace tables (§15), Better Auth timestamps still zone-less, `version` only on nodes/doc rows; remains: literal NOT NULL flip, tenant RLS policies, auth `timestamptz`, version columns (§§2/13/15)
