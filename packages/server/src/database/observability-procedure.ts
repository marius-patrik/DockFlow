import { getPool } from '@dockflow/client/db/index';
import { poolBudget } from '@dockflow/client/db/pool-budget';
import { resolvePoolConfig } from '@dockflow/client/db/resolve-pool-config';
import { TRPCError } from '@trpc/server';
import { jobsWorkerStatus } from '../jobs/start-jobs-worker';
import { outboxRelayStatus } from '../outbox-relay';
import { hostProcedure } from '../procedure';
import { settingsCache } from '../settings-cache';
import { collectDbObservability } from './collect-db-observability';
import { base } from './database-inputs';

/**
 * DB observability for the built-in Postgres (database.md §21),
 * host-access only: connection/lock/statement detail is
 * infrastructure. Saved connections return `applicable: false`.
 * Includes the §16 pool budget for this instance count
 * (`DATABASE_INSTANCES`, default 1) and settings-cache stats (§17).
 */
export const databaseObservabilityProcedure = {
  observability: hostProcedure.input(base).query(async ({ input }) => {
    if (input.connectionId) return { applicable: false as const };
    const pool = getPool();
    if (!pool) {
      throw new TRPCError({
        code: 'SERVICE_UNAVAILABLE',
        message: 'DATABASE_URL is not configured',
      });
    }
    const snapshot = await collectDbObservability({
      query: (text) => pool.query(text),
      pool: { total: pool.totalCount, idle: pool.idleCount, waiting: pool.waitingCount },
    });
    const instances = Number.parseInt(process.env.DATABASE_INSTANCES ?? '', 10);
    const budget = poolBudget({
      instances: Number.isFinite(instances) && instances > 0 ? instances : 1,
      poolMax: resolvePoolConfig(process.env, '').max,
      maxConnections: snapshot.maxConnections,
    });
    return {
      applicable: true as const,
      ...snapshot,
      budget,
      settingsCache: settingsCache.stats(),
      outboxRelay: outboxRelayStatus(),
      jobsWorker: jobsWorkerStatus(),
    };
  }),
};
