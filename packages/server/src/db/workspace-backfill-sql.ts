/**
 * Workspace_id backfill (DB slice 5, PLAN row 27, issue #322;
 * database-contracts §13 DB-2 expand phase). Idempotent SQL run by the
 * checked-in migration and by `bun run db:push` after the schema push,
 * so both convergence paths land the same state:
 *
 * 1. Every account gets its personal workspace (+ owner membership) —
 *    the tenant unit existing rows backfill to. Slug `personal`, or a
 *    deterministic suffixed slug when the account already used it for a
 *    shared workspace.
 * 2. Every workspace-owned table's null `workspace_id` fills from the
 *    owner's personal workspace. Rows written by the previous app
 *    version (null) converge on the next run; the stamp trigger
 *    (`workspace-stamp-sql.ts`) fills new writes at insert, so no
 *    writer can produce a fresh null. Contract tables below carry a
 *    validated `workspace_id is not null` CHECK; the literal
 *    `SET NOT NULL` flip is the final mechanical step once a deploy
 *    cycle proves zero nulls via `bun run db:backfill-workspaces`.
 * 3. `workspaces.storage_bytes` reconciles from the logical bytes of
 *    `file_versions` + `media_derivatives` + `doc_versions` (contracts §10 D9).
 *
 * Table list mirrors the workspace-owned classification in
 * database-contracts §2.1 plus nodes/search/audit/outbox/layouts.
 * User-owned tables (settings, browser, clipboard, keychain, …) keep
 * `user_id` as their tenant key and are deliberately absent.
 */
export const WORKSPACE_BACKFILL_TABLES: ReadonlyArray<{
  table: string;
  ownerColumn: string;
}> = [
  { table: 'diagrams', ownerColumn: 'user_id' },
  { table: 'illustrator_documents', ownerColumn: 'user_id' },
  { table: 'presentations', ownerColumn: 'user_id' },
  { table: 'sheet_workbooks', ownerColumn: 'user_id' },
  { table: 'blender_scenes', ownerColumn: 'user_id' },
  { table: 'cad_designs', ownerColumn: 'user_id' },
  { table: 'document_states', ownerColumn: 'user_id' },
  { table: 'music_playlists', ownerColumn: 'user_id' },
  { table: 'video_playlists', ownerColumn: 'user_id' },
  { table: 'music_tracks', ownerColumn: 'user_id' },
  { table: 'music_podcasts', ownerColumn: 'user_id' },
  { table: 'music_podcast_episodes', ownerColumn: 'user_id' },
  { table: 'music_stations', ownerColumn: 'user_id' },
  { table: 'music_history', ownerColumn: 'user_id' },
  { table: 'music_queue', ownerColumn: 'user_id' },
  { table: 'music_acquisitions', ownerColumn: 'user_id' },
  { table: 'video_library_items', ownerColumn: 'user_id' },
  { table: 'video_bookmarks', ownerColumn: 'user_id' },
  { table: 'conversations', ownerColumn: 'user_id' },
  { table: 'db_connections', ownerColumn: 'user_id' },
  { table: 'ssh_hosts', ownerColumn: 'user_id' },
  { table: 'layouts', ownerColumn: 'user_id' },
  { table: 'nodes', ownerColumn: 'owner_id' },
  { table: 'search_chunks', ownerColumn: 'user_id' },
  { table: 'audit_events', ownerColumn: 'user_id' },
  { table: 'outbox_events', ownerColumn: 'user_id' },
];

/**
 * Contract tables: owner column is NOT NULL, so every row belongs to
 * exactly one personal workspace and `workspace_id` must end non-null
 * (validated CHECK today, `SET NOT NULL` as the final flip).
 * `audit_events`/`outbox_events` stay nullable by design: system/token
 * actors have no user, and workspace erasure set-nulls the trail.
 */
export const WORKSPACE_CONTRACT_TABLES = WORKSPACE_BACKFILL_TABLES.filter(
  ({ table }) => table !== 'audit_events' && table !== 'outbox_events',
);

/** Personal-workspace creation alone (step 1), for the backfill job. */
export const PERSONAL_WORKSPACE_ENSURE_SQL = `
insert into workspaces (id, owner_id, name, slug, kind)
select gen_random_uuid(), u.id, 'Personal',
  case when exists (
    select 1 from workspaces w where w.owner_id = u.id and w.slug = 'personal'
  ) then 'personal-' || substr(md5(u.id), 1, 8) else 'personal' end,
  'personal'
from "user" u
where not exists (
  select 1 from workspaces w
  where w.owner_id = u.id and w.kind = 'personal' and w.deleted_at is null
)
on conflict do nothing;
insert into workspace_members (workspace_id, user_id, role)
select w.id, w.owner_id, 'owner' from workspaces w
where w.kind = 'personal' and w.deleted_at is null
on conflict do nothing;
`;

export const WORKSPACE_BACKFILL_SQL = `${PERSONAL_WORKSPACE_ENSURE_SQL}${WORKSPACE_BACKFILL_TABLES.map(
  ({ table, ownerColumn }) =>
    `update ${table} set workspace_id = w.id from workspaces w ` +
    `where w.owner_id = ${table}.${ownerColumn} and w.kind = 'personal' ` +
    `and w.deleted_at is null and ${table}.workspace_id is null;`,
).join('\n')}
update workspaces w set storage_bytes =
  coalesce((select sum(b.size_bytes) from file_versions fv
    join blobs b on b.sha256 = fv.blob_sha where fv.workspace_id = w.id), 0)
  + coalesce((select sum(b.size_bytes) from media_derivatives md
    join blobs b on b.sha256 = md.blob_sha where md.workspace_id = w.id), 0)
  + coalesce((select sum(b.size_bytes) from doc_versions dv
    join blobs b on b.sha256 = dv.blob_sha where dv.workspace_id = w.id), 0);
`;
