import { describe, expect, test } from 'bun:test';
import { collectDbObservability } from '../../../packages/server/src/database/collect-db-observability';
import { observabilityPostgresFlags } from '../../../packages/server/src/db/observability-postgres-flags';

/**
 * §21 preload parity: the embedded cluster and the compose
 * deployment start Postgres with the same observability settings,
 * so `pg_stat_statements` ranking, sampled `auto_explain` and the
 * slow-query log exist on both shipped routes. Autovacuum lag maps
 * from `pg_stat_user_tables` into the snapshot and its alert.
 */
describe('observability preload (§21)', () => {
  test('compose passes exactly the shared flags at the default threshold', async () => {
    const compose = await Bun.file(new URL('../../../docker-compose.yml', import.meta.url)).text();
    const composeSettings = [
      ...compose.matchAll(/^\s+- ([a-z_]+\.[a-z_]+=\S+|[a-z_]+=\S+)$/gm),
    ].map((match) => match[1]);
    const flagSettings = observabilityPostgresFlags().filter((flag) => flag !== '-c');
    expect(composeSettings).toEqual(flagSettings);
  });

  test('slow threshold drives auto_explain and the slow log together', () => {
    const flags = observabilityPostgresFlags(250);
    expect(flags).toContain('auto_explain.log_min_duration=250');
    expect(flags).toContain('log_min_duration_statement=250');
    expect(flags).toContain('shared_preload_libraries=pg_stat_statements,auto_explain');
    expect(flags).toContain('auto_explain.log_parameter_max_length=0');
    expect(observabilityPostgresFlags(-1)).toContain('log_min_duration_statement=-1');
  });

  test('autovacuum lag maps into the snapshot and alerts', async () => {
    const query = async (text: string) => {
      if (text.includes('pg_stat_activity')) {
        return {
          rows: [{ connections: 5, max_connections: 100, long_transactions: 0, lock_waits: 0 }],
        };
      }
      if (text.includes('last_autovacuum')) {
        return { rows: [{ lagging_tables: '2', oldest_seconds: '90000' }] };
      }
      if (text.includes('pg_stat_user_tables')) return { rows: [{ live: 10, dead: 1 }] };
      if (text.includes('pg_stat_database')) return { rows: [{ hit: 10, read: 0 }] };
      if (text.includes('outbox_events')) return { rows: [{ oldest_seconds: null, pending: 0 }] };
      return { rows: [] };
    };
    const snapshot = await collectDbObservability({
      query,
      pool: { total: 1, idle: 1, waiting: 0 },
    });
    expect(snapshot.autovacuumLaggingTables).toBe(2);
    expect(snapshot.autovacuumOldestSeconds).toBe(90000);
    expect(snapshot.alerts).toContain('tables with dead tuples not autovacuumed in 24h');
  });
});
