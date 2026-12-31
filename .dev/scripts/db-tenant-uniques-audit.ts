/**
 * `bun run db:audit-tenant-uniques [--print-sql]` — read-only dedupe /
 * cross-tenant audit for the per-tenant uniques + composite tenant FK
 * flip (PLAN row 9, database.md §2 boxes 2–3): reports collisions that
 * would break re-keying uniques on `workspace_id`, child rows whose
 * workspace disagrees with their parent, orphan plain references, null
 * `workspace_id` on flip tables and parent-mismatched join rows.
 * Exits non-zero unless every check is at zero violations (READY), so
 * the flip can gate on it alongside `db:backfill-workspaces --check`.
 * `--print-sql` prints the prepared flip SQL and touches no database.
 * Runs as the migrator role when configured, like `db:push`.
 */
if (import.meta.main) {
  if (process.argv.includes('--print-sql')) {
    const { TENANT_UNIQUES_SQL } = await import('../../packages/server/src/db/tenant-uniques-sql');
    console.log(TENANT_UNIQUES_SQL);
    process.exit(0);
  }
  const databaseUrl = process.env.MIGRATION_DATABASE_URL?.trim() || process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('db:audit-tenant-uniques: MIGRATION_DATABASE_URL or DATABASE_URL is required');
    process.exit(1);
  }
  const { Pool } = await import('pg');
  const { runTenantUniquesAudit } = await import(
    '../../packages/server/src/db/tenant-uniques-audit'
  );
  const pool = new Pool({
    connectionString: databaseUrl,
    options: '-c search_path=app,auth,system,public,pg_temp',
  });
  try {
    const report = await runTenantUniquesAudit(async (text, params) => {
      const result = await pool.query(text, params);
      return { rows: result.rows, rowCount: result.rowCount };
    });
    for (const check of report.checks) {
      console.log(`${check.id}: ${check.totalViolations} violation(s) in ${check.groups} group(s)`);
      for (const sample of check.samples) {
        console.log(`  ${sample.detail} (+${sample.violations})`);
      }
    }
    console.log(
      report.ready
        ? 'tenant uniques flip readiness: READY (zero violations)'
        : `tenant uniques flip readiness: NOT READY (${report.totalViolations} violation(s))`,
    );
    if (!report.ready) process.exit(1);
  } finally {
    await pool.end();
  }
}
