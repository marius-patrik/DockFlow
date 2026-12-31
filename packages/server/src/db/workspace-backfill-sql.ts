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
 *    literal `SET NOT NULL` (migration 0038, after the serving host
 *    reported zero nulls across all 27 workspace tables); this
 *    backfill stays as the idempotent convergence path.
 * 3. Parent-derived children (row 9 expand phase,
 *    `WORKSPACE_PARENT_BACKFILL_TABLES`): tables whose tenant is their
 *    defining parent row fill `workspace_id` from that parent, after
 *    the owner tables above so the parent is already filled. The
 *    parent stamp trigger keeps new writes derived the same way.
 * 4. `workspaces.storage_bytes` reconciles from the logical bytes of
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
  { table: 'media_assets', ownerColumn: 'owner_id' },
  { table: 'search_chunks', ownerColumn: 'user_id' },
  { table: 'db_export_schedules', ownerColumn: 'user_id' },
  { table: 'audit_events', ownerColumn: 'user_id' },
  { table: 'outbox_events', ownerColumn: 'user_id' },
];

/**
 * Contract tables: owner column is NOT NULL, so every row belongs to
 * exactly one personal workspace and `workspace_id` must end non-null
 * (literal `SET NOT NULL` since migration 0038).
 * `audit_events`/`outbox_events` stay nullable by design: system/token
 * actors have no user, and workspace erasure set-nulls the trail.
 */
export const WORKSPACE_CONTRACT_TABLES = WORKSPACE_BACKFILL_TABLES.filter(
  ({ table }) => table !== 'audit_events' && table !== 'outbox_events',
);

/**
 * Parent-derived children (PLAN row 9, database.md §2 box 3): the
 * composite-FK children that carried no `workspace_id` in the
 * tenant-uniques inventory. Their workspace is not an independent
 * choice — it is the defining parent's workspace, backfilled from the
 * parent and stamped from the parent on every write
 * (`workspace-stamp-sql.ts`), so the composite FK flip only has to
 * swap the FK shape. `user_active_host` is the one nullable-parent
 * case: `host_id` null means Local, and the row then belongs to the
 * owner's personal workspace (`fallbackOwnerColumn`).
 * `outbox_deliveries` is the system-nullable case (ADR-0039): its
 * parent `outbox_events.workspace_id` is legitimately null for
 * system rows, so the child workspace is null exactly when the
 * event's is — stamped exactly (null forced), propagated on parent
 * workspace transitions, and exempt from null-free readiness.
 */
export interface WorkspaceParentBackfillTable {
  table: string;
  parentColumn: string;
  parentTable: string;
  fallbackOwnerColumn?: string;
  /** Parent workspace is legitimately null for system rows (ADR-0039). */
  systemNullable?: boolean;
}

export const WORKSPACE_PARENT_BACKFILL_TABLES: ReadonlyArray<WorkspaceParentBackfillTable> = [
  { table: 'chat_messages', parentColumn: 'conversation_id', parentTable: 'conversations' },
  { table: 'music_playlist_items', parentColumn: 'playlist_id', parentTable: 'music_playlists' },
  { table: 'video_playlist_items', parentColumn: 'playlist_id', parentTable: 'video_playlists' },
  {
    table: 'music_podcast_bookmarks',
    parentColumn: 'episode_id',
    parentTable: 'music_podcast_episodes',
  },
  {
    table: 'user_active_host',
    parentColumn: 'host_id',
    parentTable: 'ssh_hosts',
    fallbackOwnerColumn: 'user_id',
  },
  {
    table: 'outbox_deliveries',
    parentColumn: 'event_id',
    parentTable: 'outbox_events',
    systemNullable: true,
  },
];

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

const OWNER_BACKFILL_UPDATES = WORKSPACE_BACKFILL_TABLES.map(
  ({ table, ownerColumn }) =>
    `update ${table} set workspace_id = w.id from workspaces w ` +
    `where w.owner_id = ${table}.${ownerColumn} and w.kind = 'personal' ` +
    `and w.deleted_at is null and ${table}.workspace_id is null;`,
).join('\n');

const PARENT_BACKFILL_UPDATES = WORKSPACE_PARENT_BACKFILL_TABLES.flatMap(
  ({ table, parentColumn, parentTable, fallbackOwnerColumn }) => {
    const updates = [
      `update ${table} set workspace_id = p.workspace_id from ${parentTable} p ` +
        `where p.id = ${table}.${parentColumn} and p.workspace_id is not null ` +
        `and ${table}.workspace_id is null;`,
    ];
    if (fallbackOwnerColumn) {
      updates.push(
        `update ${table} set workspace_id = w.id from workspaces w ` +
          `where w.owner_id = ${table}.${fallbackOwnerColumn} and w.kind = 'personal' ` +
          `and w.deleted_at is null and ${table}.${parentColumn} is null ` +
          `and ${table}.workspace_id is null;`,
      );
    }
    return updates;
  },
).join('\n');

const STORAGE_RECONCILE_SQL = `update workspaces w set storage_bytes =
  coalesce((select sum(b.size_bytes) from file_versions fv
    join blobs b on b.sha256 = fv.blob_sha where fv.workspace_id = w.id), 0)
  + coalesce((select sum(b.size_bytes) from media_derivatives md
    join blobs b on b.sha256 = md.blob_sha where md.workspace_id = w.id), 0)
  + coalesce((select sum(b.size_bytes) from media_derivatives md
    cross join lateral jsonb_array_elements(coalesce(md.metadata->'segments', '[]'::jsonb)) seg
    join blobs b on b.sha256 = seg->>'sha256' where md.workspace_id = w.id), 0)
  + coalesce((select sum(b.size_bytes) from doc_versions dv
    join blobs b on b.sha256 = dv.blob_sha where dv.workspace_id = w.id), 0);
`;

/**
 * Owner-table backfill alone: the shape migrations 0016/0019 carry
 * verbatim, and the pre-push convergence in `db:push` (a database
 * that predates the parent-derived columns cannot run the child
 * updates yet; the owner CHECKs are what the pre-push phase protects).
 */
export const WORKSPACE_OWNER_BACKFILL_SQL = `${PERSONAL_WORKSPACE_ENSURE_SQL}${OWNER_BACKFILL_UPDATES}\n${STORAGE_RECONCILE_SQL}`;

/** Full convergence: owner tables, then parent-derived children. */
export const WORKSPACE_BACKFILL_SQL =
  `${PERSONAL_WORKSPACE_ENSURE_SQL}${OWNER_BACKFILL_UPDATES}\n` +
  `${PARENT_BACKFILL_UPDATES}\n${STORAGE_RECONCILE_SQL}`;
