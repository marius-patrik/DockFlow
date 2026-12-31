/**
 * `bun run db:audit-indexes [--gate] [--min-window-days N]` —
 * read-only index audit (database.md §6): inventory vs
 * `pg_stat_user_indexes`, provably redundant (exact-duplicate /
 * prefix) btrees, unused indexes gated on a representative stats
 * window (default 30d since reset; shorter/unknown windows report
 * `watch` with the reason named and drop nothing), and
 * pg_trgm/GiST/BRIN/HNSW readiness with the missing domain or
 * extension named. `--gate` exits non-zero when a redundant index
 * or an unused drop candidate exists, so a drop pass can gate on
 * it; watch/no-domain/blocked verdicts never fail the gate.
 * Runs as the migrator role when configured, like `db:push`.
 */
if (import.meta.main) {
  const databaseUrl = process.env.MIGRATION_DATABASE_URL?.trim() || process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('db:audit-indexes: MIGRATION_DATABASE_URL or DATABASE_URL is required');
    process.exit(1);
  }
  const windowFlag = process.argv.indexOf('--min-window-days');
  const windowDays = windowFlag >= 0 ? Number(process.argv[windowFlag + 1]) : Number.NaN;
  const { Pool } = await import('pg');
  const { collectIndexAudit } = await import(
    '../../packages/server/src/database/collect-index-audit'
  );
  const pool = new Pool({
    connectionString: databaseUrl,
    options: '-c search_path=app,auth,system,public,pg_temp',
  });
  try {
    const report = await collectIndexAudit({
      query: async (text) => {
        const result = await pool.query(text);
        return { rows: result.rows };
      },
      minWindowSeconds:
        Number.isFinite(windowDays) && windowDays >= 0 ? windowDays * 86400 : undefined,
    });
    const ageDays =
      report.statsResetAgeSeconds === null
        ? 'unknown'
        : `${Math.floor(report.statsResetAgeSeconds / 86400)}d`;
    console.log(
      `indexes: ${report.indexCount} (${report.totalIndexBytes} bytes), ` +
        `stats window ${ageDays} (representative ${Math.floor(report.minWindowSeconds / 86400)}d), ` +
        `reclaimable ${report.reclaimableBytes} bytes`,
    );
    for (const verdict of report.redundant) {
      console.log(
        `REDUNDANT ${verdict.table}.${verdict.name} (${verdict.kind}, covered by ` +
          `${verdict.coveredBy}, ${verdict.sizeBytes} bytes)`,
      );
    }
    for (const verdict of report.unused) {
      console.log(
        `${verdict.status === 'drop-candidate' ? 'UNUSED-DROP' : 'UNUSED-WATCH'} ` +
          `${verdict.table}.${verdict.name} (${verdict.sizeBytes} bytes): ${verdict.reason}`,
      );
    }
    for (const verdict of report.extensions) {
      console.log(`${verdict.mechanism}: ${verdict.status} — ${verdict.reason}`);
    }
    const dropCandidates = report.unused.filter(
      (verdict) => verdict.status === 'drop-candidate',
    ).length;
    console.log(
      `index audit: ${report.redundant.length} redundant, ${dropCandidates} unused ` +
        `drop candidate(s), ${report.unused.length - dropCandidates} unused watch`,
    );
    if (process.argv.includes('--gate') && (report.redundant.length > 0 || dropCandidates > 0)) {
      process.exit(1);
    }
  } finally {
    await pool.end();
  }
}
