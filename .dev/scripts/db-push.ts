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
 * (packages/client/src/db/search-schema.ts) fails on a fresh database
 * with "operator class gin_trgm_ops does not exist" unless pg_trgm
 * exists first. Production gets the same DDL from migration 0025,
 * which creates the extension before the index.
 */
export const DB_PUSH_PRE_PUSH_EXTENSION_SQL = 'CREATE EXTENSION IF NOT EXISTS pg_trgm';

/** Refusal reason for a production env, or null when push may run. */
export function dbPushRefusal(env: Record<string, string | undefined>): string | null {
  const marker =
    env.NODE_ENV === 'production'
      ? 'NODE_ENV=production'
      : env.DOCKFLOW_ENV === 'production'
        ? 'DOCKFLOW_ENV=production'
        : null;
  if (!marker) return null;
  return (
    `db:push refused (${marker}): production schema changes use reviewed ` +
    'migrations only — bun run db:generate, review the SQL, then ' +
    'bun run db:migrate (expand-contract, #337).'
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
  const pool = databaseUrl ? new Pool({ connectionString: databaseUrl }) : null;
  try {
    if (pool) {
      // Workspace RLS policies reference the SECURITY DEFINER
      // membership helper (packages/server/src/db/rls-helpers.ts);
      // create it before drizzle-kit pushes those policies so a fresh
      // database converges. Production gets the same DDL from the
      // checked-in migration.
      const { RLS_HELPERS_SQL } = await import('../../packages/server/src/db/rls-helpers');
      await pool.query(RLS_HELPERS_SQL);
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
        `select to_regclass('public.workspaces') is not null as has_workspaces, ` +
          `exists (select 1 from information_schema.columns ` +
          `where table_schema = 'public' and table_name = 'diagrams' ` +
          `and column_name = 'workspace_id') as has_workspace_id`,
      );
      if (rows[0]?.has_workspaces && rows[0]?.has_workspace_id) {
        const { WORKSPACE_OWNER_STAMP_SQL } = await import(
          '../../packages/server/src/db/workspace-stamp-sql'
        );
        const { WORKSPACE_OWNER_BACKFILL_SQL } = await import(
          '../../packages/server/src/db/workspace-backfill-sql'
        );
        await pool.query(WORKSPACE_OWNER_STAMP_SQL);
        await pool.query(WORKSPACE_OWNER_BACKFILL_SQL);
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
      // Tenant-table RLS policies (rows 9/47) converge on the push
      // path too: drizzle-kit does not model them, migration 0034
      // carries the same SQL for production. Idempotent.
      const { TENANT_RLS_SQL } = await import('../../packages/server/src/db/tenant-rls-sql');
      // Audit/outbox member-or-system policies (migration 0035)
      // converge the same way; idempotent.
      const { AUDIT_OUTBOX_RLS_SQL } = await import(
        '../../packages/server/src/db/audit-outbox-rls-sql'
      );
      // Share-path policies (migration 0036: CAD collaboration
      // guest/member) converge the same way; idempotent. The
      // SECURITY DEFINER share helpers ride RLS_HELPERS_SQL above.
      const { SHARE_RLS_SQL } = await import('../../packages/server/src/db/share-rls-sql');
      await pool.query(WORKSPACE_STAMP_SQL);
      await pool.query(WORKSPACE_BACKFILL_SQL);
      await pool.query(APPEND_ONLY_SQL);
      await pool.query(TENANT_RLS_SQL);
      await pool.query(AUDIT_OUTBOX_RLS_SQL);
      await pool.query(SHARE_RLS_SQL);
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
