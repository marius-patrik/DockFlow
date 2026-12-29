/**
 * `bun run db:push` — local-dev schema push, production-refused
 * (TODO row 121, #337). Production schema changes go through reviewed
 * migrations only: `bun run db:generate` then `bun run db:migrate`
 * (expand–contract). A push against a production database applies an
 * unreviewed diff with no migration record and no rollback path, so
 * this wrapper refuses before drizzle-kit ever sees the target.
 */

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
  // Workspace RLS policies reference the SECURITY DEFINER membership
  // helper (packages/server/src/db/rls-helpers.ts); create it before drizzle-kit
  // pushes those policies so a fresh database converges. Production
  // gets the same DDL from the checked-in migration.
  const databaseUrl = process.env.DATABASE_URL;
  if (databaseUrl) {
    const { Pool } = await import('pg');
    const { RLS_HELPERS_SQL } = await import('../../packages/server/src/db/rls-helpers');
    const pool = new Pool({ connectionString: databaseUrl });
    try {
      await pool.query(RLS_HELPERS_SQL);
    } finally {
      await pool.end();
    }
  }
  const proc = Bun.spawn(['bun', 'x', 'drizzle-kit', 'push', ...process.argv.slice(2)], {
    stdin: 'inherit',
    stdout: 'inherit',
    stderr: 'inherit',
  });
  process.exit(await proc.exited);
}
