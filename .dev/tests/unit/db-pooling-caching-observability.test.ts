import { describe, expect, test } from 'bun:test';
import { parseYaml } from '@/lib/parse-yaml';
import { cacheKey } from '../../../packages/server/src/cache-key';
import { createCacheAside } from '../../../packages/server/src/create-cache-aside';
import { collectDbObservability } from '../../../packages/server/src/database/collect-db-observability';
import { evaluateDbAlerts } from '../../../packages/server/src/database/evaluate-db-alerts';
import { poolBudget } from '../../../packages/server/src/db/pool-budget';
import { resolveDirectClientConfig } from '../../../packages/server/src/db/resolve-direct-client-config';
import { resolvePoolConfig } from '../../../packages/server/src/db/resolve-pool-config';
import { resolveReadTarget } from '../../../packages/server/src/db/resolve-read-target';

/**
 * DB checklist rows 15/17/19/21/23 (database.md §13/§16/§17/§19/§21):
 * pool config + budget, direct connections, replica routing,
 * tenant-scoped cache-aside, observability snapshot + alerts.
 */

describe('pool config (§16/§13/§21)', () => {
  test('defaults: bounded pool, timeouts, UTC session, slow-query log', () => {
    const resolved = resolvePoolConfig({}, 'postgres://db/app');
    expect(resolved.mode).toBe('direct');
    expect(resolved.max).toBe(10);
    expect(resolved.pool.connectionTimeoutMillis).toBe(5_000);
    expect(resolved.pool.statement_timeout).toBe(30_000);
    expect(resolved.pool.idle_in_transaction_session_timeout).toBe(60_000);
    expect(resolved.pool.application_name).toBe('dockflow-app');
    expect(resolved.pool.options).toBe(
      '-c TimeZone=UTC -c search_path=app,auth,system,public,pg_temp',
    );
    expect(resolved.slowLogMs).toBe(1000);
  });

  test('env overrides and PgBouncer mode are honoured', () => {
    const resolved = resolvePoolConfig(
      {
        DATABASE_POOL_MAX: '4',
        DATABASE_POOL_MODE: 'pgbouncer-transaction',
        DATABASE_SLOW_QUERY_LOG_MS: '-1',
        DATABASE_APPLICATION_NAME: 'dockflow-app-2',
      },
      'postgres://pooler/app',
    );
    expect(resolved.mode).toBe('pgbouncer-transaction');
    expect(resolved.max).toBe(4);
    expect(resolved.pool.application_name).toBe('dockflow-app-2');
    expect(resolved.slowLogMs).toBe(-1);
    expect(resolved.pool.options).toBe(
      '-c TimeZone=UTC -c search_path=app,auth,system,public,pg_temp',
    );
  });

  test('budget counts pool + listener per instance plus reserves', () => {
    const budget = poolBudget({ instances: 2, poolMax: 10, maxConnections: 100 });
    expect(budget.perInstance).toBe(11);
    expect(budget.total).toBe(27);
    expect(budget.headroom).toBe(73);
    expect(budget.withinBudget).toBe(true);
    expect(budget.needsPooler).toBe(false);
    const over = poolBudget({ instances: 20, poolMax: 10, maxConnections: 100 });
    expect(over.withinBudget).toBe(false);
    expect(over.needsPooler).toBe(true);
  });

  test('direct clients bypass the pooler and name their purpose', () => {
    const config = resolveDirectClientConfig(
      { DATABASE_URL: 'postgres://pooler/app', DATABASE_DIRECT_URL: 'postgres://db/app' },
      'listener',
    );
    expect(config?.connectionString).toBe('postgres://db/app');
    expect(config?.application_name).toBe('dockflow-listener');
    expect(resolveDirectClientConfig({}, 'migrator')).toBeNull();
    expect(
      resolveDirectClientConfig({ DATABASE_URL: 'postgres://db/app' }, 'long-job')
        ?.application_name,
    ).toBe('dockflow-long-job');
  });

  test('replica routing pins read-your-writes to primary', () => {
    expect(resolveReadTarget({})).toBe('primary');
    expect(resolveReadTarget({ DATABASE_REPLICA_URL: 'postgres://replica/app' })).toBe('replica');
    expect(
      resolveReadTarget(
        { DATABASE_REPLICA_URL: 'postgres://replica/app' },
        { readYourWrites: true },
      ),
    ).toBe('primary');
  });
});

describe('cache-aside (§17)', () => {
  test('keys carry tenant and version; empty tenant is refused', () => {
    expect(cacheKey({ tenantId: 'ws-1', namespace: 'settings', version: 1, id: 'self' })).toBe(
      'settings:v1:ws-1:self',
    );
    expect(() =>
      cacheKey({ tenantId: ' ', namespace: 'settings', version: 1, id: 'self' }),
    ).toThrow('cache key requires tenant');
  });

  test('workspace segment scopes the key and prefix-invalidates per workspace', async () => {
    const key = cacheKey({
      tenantId: 'user-1',
      workspaceId: 'ws-9',
      namespace: 'settings',
      version: 1,
      id: 'self',
    });
    expect(key).toBe('settings:v1:ws:ws-9:user-1:self');
    expect(() =>
      cacheKey({
        tenantId: 'user-1',
        workspaceId: ' ',
        namespace: 'settings',
        version: 1,
        id: 'x',
      }),
    ).toThrow('workspace segment must not be empty');
    const cache = createCacheAside<number>({ ttlMs: 1000, maxEntries: 10 });
    await cache.get(key, async () => 1);
    await cache.get('settings:v1:ws:ws-9:user-2:self', async () => 2);
    await cache.get('settings:v1:ws:ws-10:user-1:self', async () => 3);
    expect(cache.invalidatePrefix('settings:v1:ws:ws-9:')).toBe(2);
    expect(cache.stats().entries).toBe(1);
  });

  test('hit, TTL expiry, delete-on-write and stats', async () => {
    let now = 0;
    let loads = 0;
    const cache = createCacheAside<number>({ ttlMs: 100, maxEntries: 10, now: () => now });
    const loader = async () => ++loads;
    expect(await cache.get('k', loader)).toBe(1);
    expect(await cache.get('k', loader)).toBe(1);
    now = 101;
    expect(await cache.get('k', loader)).toBe(2);
    cache.invalidate('k');
    expect(await cache.get('k', loader)).toBe(3);
    expect(cache.stats()).toEqual({ hits: 1, misses: 3, entries: 1, hitRatio: 0.25 });
  });

  test('single-flight: concurrent misses run one loader', async () => {
    let loads = 0;
    const cache = createCacheAside<number>({ ttlMs: 1000, maxEntries: 10 });
    const loader = async () => {
      loads += 1;
      await Bun.sleep(10);
      return loads;
    };
    const results = await Promise.all([
      cache.get('hot', loader),
      cache.get('hot', loader),
      cache.get('hot', loader),
    ]);
    expect(results).toEqual([1, 1, 1]);
    expect(loads).toBe(1);
  });

  test('prefix invalidation and LRU bound', async () => {
    const cache = createCacheAside<number>({ ttlMs: 1000, maxEntries: 2 });
    await cache.get('settings:v1:a:self', async () => 1);
    await cache.get('settings:v1:b:self', async () => 2);
    await cache.get('layouts:v1:a:self', async () => 3);
    expect(cache.stats().entries).toBe(2);
    expect(cache.invalidatePrefix('settings:v1:b')).toBe(1);
    expect(cache.stats().entries).toBe(1);
  });
});

describe('observability (§21)', () => {
  test('snapshot maps catalog rows and derives ratios + alerts', async () => {
    const query = async (text: string) => {
      if (text.includes('pg_stat_activity')) {
        return {
          rows: [
            { connections: '90', max_connections: 100, long_transactions: '1', lock_waits: '2' },
          ],
        };
      }
      if (text.includes('pg_stat_user_tables')) return { rows: [{ live: '80', dead: '20' }] };
      if (text.includes('pg_stat_database')) return { rows: [{ hit: '95', read: '5' }] };
      if (text.includes('outbox_events'))
        return { rows: [{ oldest_seconds: '600', pending: '3' }] };
      return { rows: [{ query: 'select $1', calls: '7', total_exec_time: 12.5 }] };
    };
    const snapshot = await collectDbObservability({
      query,
      pool: { total: 10, idle: 2, waiting: 1 },
    });
    expect(snapshot.connections).toBe(90);
    expect(snapshot.deadTupleRatio).toBe(0.2);
    expect(snapshot.cacheHitRatio).toBe(0.95);
    expect(snapshot.outboxPending).toBe(3);
    expect(snapshot.pgStatStatements).toBe(true);
    expect(snapshot.topStatements).toEqual([
      { query: 'select $1', calls: 7, totalExecTimeMs: 12.5 },
    ]);
    expect(snapshot.alerts).toContain('connections above 80% of max_connections');
    expect(snapshot.alerts).toContain('oldest undelivered outbox event older than 5m');
  });

  test('index bloat estimate maps and alerts (§21)', async () => {
    const query = async (text: string) => {
      if (text.includes('pg_stat_activity'))
        return { rows: [{ connections: '1', max_connections: 100 }] };
      if (text.includes('pg_stat_user_tables')) return { rows: [{ live: '10', dead: '0' }] };
      if (text.includes('pg_stat_database')) return { rows: [{ hit: '99', read: '1' }] };
      if (text.includes('bloated')) return { rows: [{ bloated: '2', bloat_bytes: '5242880' }] };
      return { rows: [{}] };
    };
    const snapshot = await collectDbObservability({
      query,
      pool: { total: 1, idle: 1, waiting: 0 },
    });
    expect(snapshot.indexBloatEstimated).toBe(true);
    expect(snapshot.bloatedIndexes).toBe(2);
    expect(snapshot.indexBloatBytes).toBe(5242880);
    expect(snapshot.alerts).toContain(
      'indexes estimated over 50% bloated (REINDEX CONCURRENTLY candidates)',
    );
    expect(
      evaluateDbAlerts({
        connections: 1,
        maxConnections: 100,
        poolWaiting: 0,
        longTransactions: 0,
        lockWaits: 0,
        outboxOldestPendingSeconds: null,
        deadTupleRatio: 0,
        cacheHitRatio: 0.99,
        pgStatStatements: true,
        bloatedIndexes: 0,
      }),
    ).toEqual([]);
  });

  test('missing pg_stat_statements and outbox degrade to facts, not failure', async () => {
    const query = async (text: string) => {
      if (text.includes('pg_stat_statements') || text.includes('outbox_events')) {
        throw new Error('relation does not exist');
      }
      if (text.includes('pg_stat_activity')) {
        return {
          rows: [{ connections: 5, max_connections: 100, long_transactions: 0, lock_waits: 0 }],
        };
      }
      return { rows: [{ live: 10, dead: 0, hit: 10, read: 0 }] };
    };
    const snapshot = await collectDbObservability({
      query,
      pool: { total: 1, idle: 1, waiting: 0 },
    });
    expect(snapshot.pgStatStatements).toBe(false);
    expect(snapshot.outboxOldestPendingSeconds).toBeNull();
    expect(snapshot.alerts).toEqual(['pg_stat_statements not enabled (shared_preload_libraries)']);
  });

  test('healthy input raises no alerts', () => {
    expect(
      evaluateDbAlerts({
        connections: 10,
        maxConnections: 100,
        poolWaiting: 0,
        longTransactions: 0,
        lockWaits: 0,
        outboxOldestPendingSeconds: 5,
        deadTupleRatio: 0.01,
        cacheHitRatio: 0.99,
        pgStatStatements: true,
      }),
    ).toEqual([]);
  });
});

describe('observability metrics round 2 (§21)', () => {
  test('replication, archiver, index and storage facts map and alert', async () => {
    const query = async (text: string) => {
      if (text.includes('pg_stat_activity')) {
        return {
          rows: [{ connections: 5, max_connections: 100, long_transactions: 0, lock_waits: 0 }],
        };
      }
      if (text.includes('pg_stat_replication')) return { rows: [{ lag_seconds: '90' }] };
      if (text.includes('pg_stat_archiver')) {
        return { rows: [{ failed_count: '2', last_failure_age_seconds: '30' }] };
      }
      if (text.includes('pg_stat_user_indexes')) {
        return { rows: [{ unused: '25', index_bytes: '4096' }] };
      }
      if (text.includes('pg_database_size')) {
        return { rows: [{ database_bytes: '1048576', workspace_count: '3' }] };
      }
      if (text.includes('pg_stat_user_tables')) return { rows: [{ live: 10, dead: 0 }] };
      if (text.includes('pg_stat_database')) return { rows: [{ hit: 10, read: 0 }] };
      if (text.includes('outbox_events')) return { rows: [{ oldest_seconds: null, pending: 0 }] };
      return { rows: [] };
    };
    const snapshot = await collectDbObservability({
      query,
      pool: { total: 1, idle: 1, waiting: 0 },
    });
    expect(snapshot.replicationLagSeconds).toBe(90);
    expect(snapshot.walArchiveFailures).toBe(2);
    expect(snapshot.walArchiveLastFailureAgeSeconds).toBe(30);
    expect(snapshot.unusedIndexes).toBe(25);
    expect(snapshot.indexBytes).toBe(4096);
    expect(snapshot.databaseBytes).toBe(1048576);
    expect(snapshot.workspaceCount).toBe(3);
    expect(snapshot.alerts).toContain('replication replay lag above 60s');
    expect(snapshot.alerts).toContain('WAL archiving has recorded failures (pg_stat_archiver)');
    expect(snapshot.alerts).toContain('more than 20 indexes have never been scanned');
  });

  test('compose deployment preloads pg_stat_statements and sampled auto_explain', async () => {
    const compose = parseYaml<{ services: { postgres: { command: string[] } } }>(
      await Bun.file(new URL('../../../docker-compose.yml', import.meta.url)).text(),
    );
    expect(compose.services.postgres.command).toEqual([
      'postgres',
      '-c',
      'shared_preload_libraries=pg_stat_statements,auto_explain',
      '-c',
      'pg_stat_statements.track=all',
      '-c',
      'auto_explain.log_min_duration=1000',
      '-c',
      'auto_explain.log_analyze=off',
      '-c',
      'auto_explain.log_timing=off',
      '-c',
      'auto_explain.log_buffers=off',
      '-c',
      'auto_explain.log_parameter_max_length=0',
      '-c',
      'auto_explain.sample_rate=0.1',
      '-c',
      'log_min_duration_statement=1000',
    ]);
  });
});
