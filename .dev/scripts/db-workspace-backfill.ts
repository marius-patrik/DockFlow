/**
 * `bun run db:backfill-workspaces [--check] [--batch-size N]` — the
 * operator form of the workspace_id backfill job (PLAN row 21,
 * issue #322): creates missing personal workspaces, fills null
 * `workspace_id` in bounded batches, and prints per-table null counts
 * plus the NOT NULL readiness verdict. `--check` counts only and
 * writes nothing. Exits non-zero when contract tables still hold
 * nulls, so a host update can gate the `SET NOT NULL` flip on it.
 * `--print-flip-sql` prints the prepared flip migration body
 * (`workspace-not-null-sql.ts`) and exits, touching no database.
 * Runs as the migrator role when configured, like `db:push`.
 */
if (import.meta.main) {
  if (process.argv.includes('--print-flip-sql')) {
    const { WORKSPACE_NOT_NULL_SQL } = await import(
      '../../packages/server/src/db/workspace-not-null-sql'
    );
    process.stdout.write(WORKSPACE_NOT_NULL_SQL);
    process.exit(0);
  }
  const checkOnly = process.argv.includes('--check');
  const batchFlag = process.argv.indexOf('--batch-size');
  const batchSize =
    batchFlag >= 0 ? Number.parseInt(process.argv[batchFlag + 1] ?? '', 10) : undefined;
  const databaseUrl = process.env.MIGRATION_DATABASE_URL?.trim() || process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('db:backfill-workspaces: MIGRATION_DATABASE_URL or DATABASE_URL is required');
    process.exit(1);
  }
  const { Pool } = await import('pg');
  const { runWorkspaceBackfill } = await import(
    '../../packages/server/src/db/workspace-backfill-job'
  );
  const pool = new Pool({ connectionString: databaseUrl });
  try {
    const report = await runWorkspaceBackfill(
      async (text, params) => {
        const result = await pool.query(text, params);
        return { rows: result.rows, rowCount: result.rowCount };
      },
      {
        checkOnly,
        ...(batchSize !== undefined && Number.isFinite(batchSize) ? { batchSize } : {}),
      },
    );
    for (const row of report.tables) {
      console.log(
        `${row.table}: nulls ${row.nullsBefore} -> ${row.nullsAfter}` +
          (row.exemptNulls > 0 ? ` (exempt system rows: ${row.exemptNulls})` : '') +
          (row.updated > 0 ? `, updated ${row.updated} in ${row.batches} batch(es)` : ''),
      );
    }
    console.log(
      report.ready
        ? 'workspace_id NOT NULL readiness: READY (zero nulls on contract tables)'
        : 'workspace_id NOT NULL readiness: NOT READY (contract tables still hold nulls)',
    );
    if (!report.ready) process.exit(1);
  } finally {
    await pool.end();
  }
}
