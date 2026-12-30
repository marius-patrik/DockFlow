/**
 * `bun run db:push` — local-dev schema push, production-refused
 * (TODO row 121, #337). Production schema changes go through reviewed
 * migrations only: `bun run db:generate` then `bun run db:migrate`
 * (expand–contract). A push against a production database applies an
 * unreviewed diff with no migration record and no rollback path, so
 * this wrapper refuses before drizzle-kit ever sees the target.
 */

/**
 * Extensions the schema's indexes depend on, created before
 * drizzle-kit push: the search projection's `gin_trgm_ops` GIN index
 * (packages/server/src/db/search-schema.ts) fails on a fresh database
 * with "operator class gin_trgm_ops does not exist" unless pg_trgm
 * exists first. Production gets the same DDL from migration 0025,
 * which creates the extension before the index.
 */
export const DB_PUSH_PRE_PUSH_EXTENSION_SQL = 'CREATE EXTENSION IF NOT EXISTS pg_trgm';

/**
 * Legacy chat seq convergence, run before the push (migration 0036
 * carries the same backfill for the migrate path): the schema now
 * declares `chat_messages.seq` NOT NULL, so a push against a
 * database with pre-seq NULL rows must fill them gapless in id
 * order first or drizzle-kit fails the ALTER. Idempotent — a
 * database with no NULL seqs updates nothing.
 */
export const DB_PUSH_CHAT_SEQ_BACKFILL_SQL = `
WITH legacy AS (
  SELECT
    m.id,
    m.conversation_id,
    row_number() OVER (PARTITION BY m.conversation_id ORDER BY m.id) AS rn,
    greatest(
      c.last_seq,
      coalesce(
        (SELECT max(x.seq) FROM "chat_messages" x WHERE x.conversation_id = m.conversation_id),
        0
      )
    ) AS base
  FROM "chat_messages" m
  JOIN "conversations" c ON c.id = m.conversation_id
  WHERE m.seq IS NULL
),
filled AS (
  UPDATE "chat_messages" m
  SET seq = legacy.base + legacy.rn
  FROM legacy
  WHERE m.id = legacy.id
  RETURNING m.conversation_id, m.seq
)
UPDATE "conversations" c
SET
  last_seq = greatest(c.last_seq, filled_max.max_seq),
  last_read_seq = greatest(c.last_read_seq, filled_max.max_seq)
FROM (
  SELECT conversation_id, max(seq) AS max_seq FROM filled GROUP BY conversation_id
) filled_max
WHERE c.id = filled_max.conversation_id`;

/** True for loopback / unix-socket database hosts (local dev only). */
export function isLocalDbHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  return (
    host === '' ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host === '::1' ||
    /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)
  );
}

/**
 * Refusal reason when push may not run, or null when it may.
 * Push is local-dev only (database.md §5): production envs refuse
 * outright, and a non-loopback target refuses unless the operator
 * explicitly overrides with DOCKFLOW_DB_PUSH_ALLOW_REMOTE=1 — a
 * remote database gets reviewed migrations, never an unreviewed
 * schema diff with no migration record.
 */
export function dbPushRefusal(env: Record<string, string | undefined>): string | null {
  const marker =
    env.NODE_ENV === 'production'
      ? 'NODE_ENV=production'
      : env.DOCKFLOW_ENV === 'production'
        ? 'DOCKFLOW_ENV=production'
        : null;
  if (marker) {
    return (
      `db:push refused (${marker}): production schema changes use reviewed ` +
      'migrations only — bun run db:generate, review the SQL, then ' +
      'bun run db:migrate (expand-contract, #337).'
    );
  }
  const target = env.MIGRATION_DATABASE_URL?.trim() || env.DATABASE_URL?.trim();
  if (!target || env.DOCKFLOW_DB_PUSH_ALLOW_REMOTE === '1') return null;
  let hostname: string;
  try {
    hostname = new URL(target).hostname;
  } catch {
    return 'db:push refused: database URL is not parseable; refusing to guess the target.';
  }
  if (isLocalDbHost(hostname)) return null;
  return (
    `db:push refused: target host "${hostname}" is not local — push is ` +
    'local-dev only; remote databases use reviewed migrations ' +
    '(bun run db:generate, review, bun run db:migrate). Set ' +
    'DOCKFLOW_DB_PUSH_ALLOW_REMOTE=1 only for a deliberate remote dev push.'
  );
}

if (import.meta.main) {
  const refusal = dbPushRefusal(process.env);
  if (refusal) {
    console.error(refusal);
    process.exit(1);
  }
  // Schema DDL runs as the migrator role when configured: after the
  // RLS enforcement switch DATABASE_URL is the non-owner app role and
  // cannot push schema (drizzle.config.ts already prefers
  // MIGRATION_DATABASE_URL; the helper/enforcement DDL here must too).
  const databaseUrl = process.env.MIGRATION_DATABASE_URL?.trim() || process.env.DATABASE_URL;
  const { Pool } = await import('pg');
  const pool = databaseUrl
    ? new Pool({
        connectionString: databaseUrl,
        options: '-c TimeZone=UTC -c search_path=app,auth,system,public,pg_temp',
      })
    : null;
  try {
    if (pool) {
      // Workspace RLS policies reference the SECURITY DEFINER
      // membership helper (packages/server/src/db/rls-helpers.ts);
      // create it before drizzle-kit pushes those policies so a fresh
      // database converges. Production gets the same DDL from the
      // checked-in migration.
      const { RLS_HELPERS_SQL } = await import('../../packages/server/src/db/rls-helpers');
      await pool.query(RLS_HELPERS_SQL);
      // Namespaces (migration 0064) converge BEFORE the push: a
      // pre-namespace database moves its public tables into
      // app/auth/system first, so drizzle-kit diffs against the
      // moved tables instead of creating empty duplicates.
      const { namespaceSql } = await import('../../packages/server/src/db/namespace-sql');
      const { configuredRoleNames: pushRoleNames } = await import(
        '../../packages/server/src/database/configured-role-names'
      );
      await pool.query(namespaceSql(pushRoleNames(process.env)));
      // pg_trgm before the push creates the gin_trgm_ops index on a
      // fresh database (DB_PUSH_PRE_PUSH_EXTENSION_SQL above).
      await pool.query(DB_PUSH_PRE_PUSH_EXTENSION_SQL);
      // Workspace_id contract convergence runs BEFORE the push too
      // (row 21): the schema carries validated
      // `workspace_id is not null` CHECKs, and drizzle-kit adding one
      // over existing null rows would fail the push. Stamp trigger
      // first (no fresh nulls), then backfill (no old nulls), then
      // the push adds the CHECKs cleanly. Guarded to databases that
      // already have the expand-phase shape; a fresh database gets
      // everything from the push + post-push convergence below.
      // Owner tables only here (row 9): a database predating the
      // parent-derived child columns cannot create their triggers or
      // run their backfill yet — the push adds the columns and the
      // post-push full convergence stamps + fills the children.
      const { rows } = await pool.query(
        `select to_regclass('app.workspaces') is not null as has_workspaces, ` +
          `exists (select 1 from information_schema.columns ` +
          `where table_schema = 'app' and table_name = 'diagrams' ` +
          `and column_name = 'workspace_id') as has_workspace_id`,
      );
      if (rows[0]?.has_workspaces && rows[0]?.has_workspace_id) {
        const { WORKSPACE_OWNER_STAMP_SQL } = await import(
          '../../packages/server/src/db/workspace-stamp-sql'
        );
        const { WORKSPACE_OWNER_BACKFILL_SQL, WORKSPACE_BACKFILL_TABLES } = await import(
          '../../packages/server/src/db/workspace-backfill-sql'
        );
        // A registry table the push has not created yet (e.g.
        // media_assets on a pre-0066 database) cannot take its stamp
        // trigger or backfill update; scope both builders to the
        // tables that exist — post-push convergence runs them whole.
        const existing = new Set(
          (
            await pool.query(
              `select tablename from pg_tables where schemaname in ('app', 'auth', 'system')`,
            )
          ).rows.map((row: { tablename: string }) => row.tablename),
        );
        const missing = WORKSPACE_BACKFILL_TABLES.map(({ table }) => table).filter(
          (table) => !existing.has(table),
        );
        const scoped = (sql: string) =>
          sql
            .split('\n')
            .filter((line) => !missing.some((table) => line.includes(table)))
            .join('\n');
        await pool.query(scoped(WORKSPACE_OWNER_STAMP_SQL));
        await pool.query(scoped(WORKSPACE_OWNER_BACKFILL_SQL));
      }
      // Chat seq NOT NULL convergence (migration 0036): fill legacy
      // NULL seqs before drizzle-kit alters the column. Guarded to
      // databases that already carry both tables + the counter.
      const seqShape = await pool.query(
        `select exists (select 1 from information_schema.columns
           where table_schema = 'app' and table_name = 'chat_messages'
             and column_name = 'seq') as has_seq,
          exists (select 1 from information_schema.columns
           where table_schema = 'app' and table_name = 'conversations'
             and column_name = 'last_seq') as has_counter`,
      );
      if (seqShape.rows[0]?.has_seq && seqShape.rows[0]?.has_counter) {
        await pool.query(DB_PUSH_CHAT_SEQ_BACKFILL_SQL);
      }
      // Unique live sibling names (migration 0051): dedupe live
      // duplicate sibling names before drizzle-kit promotes
      // nodes_live_parent_lower_name_idx to the partial unique
      // index, or the push fails creating it over existing data.
      // Guarded to databases that already carry the nodes table.
      const nodesShape = await pool.query(
        `select to_regclass('app.nodes') is not null as has_nodes`,
      );
      if (nodesShape.rows[0]?.has_nodes) {
        const { NODE_SIBLING_DEDUPE_SQL } = await import(
          '../../packages/server/src/db/node-sibling-dedupe-sql'
        );
        await pool.query(NODE_SIBLING_DEDUPE_SQL);
      }
      // Chat sender/UUIDv7 contract convergence (database.md §12,
      // migration 0039): a database still carrying the expand shape
      // (serial id + uuid_id, no sender_id) runs the contract
      // statements — sender backfill from the conversation owner,
      // uuid backfill, PK swap — before drizzle-kit pushes, so the
      // push diff is empty for chat_messages instead of a type-change
      // prompt over live rows. Fresh databases skip (push creates the
      // contract shape directly); contracted ones skip (sender_id
      // already present). The serving host updates schema via
      // db:push, so this is its migration path for the contract.
      const chatShape = await pool.query(
        `select exists (select 1 from information_schema.columns
           where table_schema = 'app' and table_name = 'chat_messages'
             and column_name = 'uuid_id') as has_uuid_id,
          exists (select 1 from information_schema.columns
           where table_schema = 'app' and table_name = 'chat_messages'
             and column_name = 'sender_id') as has_sender_id`,
      );
      // Settings/layouts named rows (database.md §1, migration
      // 0068): a database still carrying the one-blob-per-user shape
      // runs the data-preserving transform before drizzle-kit
      // pushes, so the push diff is empty for these tables instead
      // of a drop/recreate prompt over live settings/layouts.
      // Fresh databases skip (push creates the named-row shape);
      // transformed ones skip (no `data` column left). Namespace
      // convergence above already moved the blob tables into app.
      const settingsShape = await pool.query(
        `select exists (select 1 from information_schema.columns
           where table_schema = 'app' and table_name = 'user_settings'
             and column_name = 'data') as has_blob`,
      );
      if (settingsShape.rows[0]?.has_blob) {
        const { SETTINGS_LAYOUTS_TRANSFORM_SQL } = await import(
          '../../packages/server/src/db/settings-layouts-rows-sql'
        );
        await pool.query(SETTINGS_LAYOUTS_TRANSFORM_SQL.replaceAll('--> statement-breakpoint', ''));
      }
      // Playlist fractional-order contract (database.md §1,
      // migration 0065): a database still carrying integer
      // `position` runs the contract statements before the push, or
      // drizzle-kit prompts for a rename decision over the
      // drop+add column pair. Fresh/contracted databases skip.
      const playlistShape = await pool.query(
        `select exists (select 1 from information_schema.columns
           where table_schema = 'app' and table_name = 'music_playlist_items'
             and column_name = 'position') as has_position`,
      );
      if (playlistShape.rows[0]?.has_position) {
        const { PLAYLIST_ORDER_CONTRACT_SQL } = await import(
          '../../packages/server/src/db/playlist-order-contract-sql'
        );
        await pool.query(PLAYLIST_ORDER_CONTRACT_SQL);
      }
      if (chatShape.rows[0]?.has_uuid_id && !chatShape.rows[0]?.has_sender_id) {
        const { chatSenderContractSql } = await import(
          '../../packages/server/src/db/chat-sender-contract-sql'
        );
        await pool.query(chatSenderContractSql().join(';\n'));
      }
    }
    const proc = Bun.spawn(['bun', 'x', 'drizzle-kit', 'push', ...process.argv.slice(2)], {
      stdin: 'inherit',
      stdout: 'inherit',
      stderr: 'inherit',
    });
    const code = await proc.exited;
    if (code !== 0) process.exit(code);
    if (pool) {
      // Re-apply role grants/default privileges/FORCE after the push:
      // new tables need app/panel DML and drizzle-kit does not model
      // FORCE, so a push must never silently unenforce RLS.
      const { rlsEnforcementSql } = await import(
        '../../packages/server/src/db/rls-enforcement-sql'
      );
      const { configuredRoleNames } = await import(
        '../../packages/server/src/database/configured-role-names'
      );
      // Workspace_id stamp + backfill and append-only history guards
      // converge on the push path too (rows 21/25): the checked-in
      // migration carries the same SQL for production migrate; a
      // push-only host must not skip personal-workspace creation,
      // null filling, the stamp triggers or the history triggers.
      // All idempotent.
      const { WORKSPACE_STAMP_SQL } = await import(
        '../../packages/server/src/db/workspace-stamp-sql'
      );
      const { WORKSPACE_BACKFILL_SQL } = await import(
        '../../packages/server/src/db/workspace-backfill-sql'
      );
      const { APPEND_ONLY_SQL } = await import('../../packages/server/src/db/append-only-sql');
      // Creator-list trashed anti-join (§22, migration 0051):
      // the SQL twin of legacyNodeId must exist before the
      // lists query it; idempotent create-or-replace.
      const { LEGACY_NODE_ID_SQL } = await import(
        '../../packages/server/src/db/legacy-node-id-sql'
      );
      // Tenant-table RLS policies (rows 9/47) converge on the push
      // path too: drizzle-kit does not model them, migration 0040
      // carries the same SQL for production. Idempotent.
      const { TENANT_RLS_SQL } = await import('../../packages/server/src/db/tenant-rls-sql');
      // Audit/outbox member-or-system policies (migration 0041)
      // converge the same way; idempotent.
      const { AUDIT_OUTBOX_RLS_SQL } = await import(
        '../../packages/server/src/db/audit-outbox-rls-sql'
      );
      // Share-path policies (migration 0042: CAD collaboration
      // guest/member) converge the same way; idempotent. The
      // SECURITY DEFINER share helpers ride RLS_HELPERS_SQL above.
      const { SHARE_RLS_SQL } = await import('../../packages/server/src/db/share-rls-sql');
      // Participants/sharing (migration 0052): owner participant
      // backfill + RLS converge the same way; idempotent.
      const { CONVERSATION_PARTICIPANT_BACKFILL_SQL, NODE_SHARING_RLS_SQL } = await import(
        '../../packages/server/src/db/node-sharing-rls-sql'
      );
      // Node comments/tags (migration 0067): RLS converges the same
      // way; idempotent.
      const { NODE_COMMENTS_TAGS_RLS_SQL } = await import(
        '../../packages/server/src/db/node-comments-tags-rls-sql'
      );
      // Serial-PK UUIDv7 expand convergence (issue #305): the push adds
      // the uuid_id columns/indexes, but only migration 0043 backfills
      // existing rows and installs the mint trigger — a push-only host
      // must land the same state, or its pre-expand rows stay null and
      // the contract phase can never verify zero nulls. Idempotent.
      const { uuidv7ExpandConvergenceSql } = await import(
        '../../packages/server/src/db/uuidv7-expand-sql'
      );
      await pool.query(WORKSPACE_STAMP_SQL);
      await pool.query(WORKSPACE_BACKFILL_SQL);
      await pool.query(APPEND_ONLY_SQL);
      await pool.query(LEGACY_NODE_ID_SQL);
      await pool.query(TENANT_RLS_SQL);
      await pool.query(AUDIT_OUTBOX_RLS_SQL);
      await pool.query(SHARE_RLS_SQL);
      await pool.query(CONVERSATION_PARTICIPANT_BACKFILL_SQL);
      await pool.query(NODE_SHARING_RLS_SQL);
      // CAD/git metadata (migration 0072, PLAN row 17): tenant RLS
      // converges the same way; idempotent.
      const { METADATA_RLS_SQL } = await import('../../packages/server/src/db/metadata-rls-sql');
      await pool.query(METADATA_RLS_SQL);
      // Node subtypes (rows 12–13): tenant RLS converges
      // the same way; idempotent.
      const { NODE_SUBTYPES_RLS_SQL } = await import(
        '../../packages/server/src/db/node-subtypes-rls-sql'
      );
      await pool.query(NODE_SUBTYPES_RLS_SQL);
      // Workspace-settings defaults RLS (migration 0068) converges
      // the same way; idempotent.
      const { WORKSPACE_SETTINGS_RLS_SQL } = await import(
        '../../packages/server/src/db/settings-layouts-rows-sql'
      );
      await pool.query(WORKSPACE_SETTINGS_RLS_SQL);
      // updated_at triggers (database.md §13): the registry in
      // updated-at-trigger-sql.ts is the same list migrations carry,
      // so a push-only host gets triggers for tables added since
      // 0011 (participants/sharing included); idempotent drop+create.
      const { updatedAtTriggerSql } = await import(
        '../../packages/server/src/db/updated-at-trigger-sql'
      );
      await pool.query(updatedAtTriggerSql());
      // pgvector HNSW expression index (row 26): created only where
      // the extension is available; stock Postgres no-ops and
      // semantic search runs exact cosine. Migration 0053 carries
      // the same SQL verbatim for the migrate path.
      const { SEARCH_EMBEDDING_HNSW_SQL } = await import(
        '../../packages/server/src/db/search-embedding-sql'
      );
      await pool.query(SEARCH_EMBEDDING_HNSW_SQL);
      await pool.query(uuidv7ExpandConvergenceSql());
      await pool.query(NODE_COMMENTS_TAGS_RLS_SQL);
      // Media assets (migration 0066): trigger + backfill converge
      // on the push path too; idempotent.
      const { MEDIA_ASSET_BACKFILL_SQL, MEDIA_ASSET_SQL } = await import(
        '../../packages/server/src/db/media-asset-sql'
      );
      await pool.query(MEDIA_ASSET_SQL);
      await pool.query(MEDIA_ASSET_BACKFILL_SQL);
      const { namespaceSql: postPushNamespaceSql } = await import(
        '../../packages/server/src/db/namespace-sql'
      );
      await pool.query(postPushNamespaceSql(configuredRoleNames(process.env)));
      await pool.query(
        rlsEnforcementSql(
          configuredRoleNames(process.env),
          Number.parseInt(process.env.DATABASE_SLOW_QUERY_LOG_MS ?? '', 10),
        ),
      );
    }
  } finally {
    await pool?.end();
  }
}
