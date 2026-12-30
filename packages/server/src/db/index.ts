import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { applyRlsContextToPool } from './apply-rls-context-to-pool';
import * as authSchema from './auth-schema';
import { resolvePoolConfig } from './resolve-pool-config';
import { resolveReadTarget } from './resolve-read-target';
import * as appSchema from './schema';

const schema = { ...appSchema, ...authSchema };

let pool: Pool | undefined;
let database: NodePgDatabase<typeof schema> | undefined;
let replicaPool: Pool | undefined;
let replicaDatabase: NodePgDatabase<typeof schema> | undefined;
let rawPool: Pool | undefined;

function makePool(connectionString: string, applicationName?: string, max?: number): Pool {
  const config = resolvePoolConfig(process.env, connectionString).pool;
  const created = new Pool({
    ...config,
    ...(applicationName ? { application_name: applicationName } : {}),
    ...(max ? { max } : {}),
  });
  // Idle-client errors (DB restart, connection terminated) are emitted
  // on the pool; unhandled they crash the API process.
  created.on('error', (error) => {
    console.error('[db] pool idle client error:', error.message);
  });
  return created;
}

export function getDb(): NodePgDatabase<typeof schema> | null {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return null;
  if (!database) {
    // App pool stamps the ambient RLS context transaction-locally on
    // every statement/transaction (database.md §15): every tenant
    // writer runs under the verified principal's GUCs.
    pool = applyRlsContextToPool(makePool(connectionString));
    database = drizzle(pool, { schema });
  }
  return database;
}

/**
 * Read path (database.md §19): replica when `DATABASE_REPLICA_URL`
 * is configured, primary for read-your-writes and by default.
 * Writes always go through `getDb()`. The replica pool carries the
 * same RLS context stamping: tenant reads are policy-bound too.
 */
export function getReadDb(
  options: { readYourWrites?: boolean } = {},
): NodePgDatabase<typeof schema> | null {
  if (resolveReadTarget(process.env, options) === 'primary') return getDb();
  const connectionString = process.env.DATABASE_REPLICA_URL?.trim();
  if (!connectionString) return getDb();
  if (!replicaDatabase) {
    replicaPool = applyRlsContextToPool(makePool(connectionString, 'dockflow-read'));
    replicaDatabase = drizzle(replicaPool, { schema });
  }
  return replicaDatabase;
}

/**
 * Raw pg pool for the database panel/observability; null when
 * DATABASE_URL is unset. Deliberately separate from the app pool
 * and unwrapped: panel SQL runs under its own contained role and
 * must never inherit a request's RLS principal, and panel
 * statements cannot starve the app pool. Small and bounded
 * (`DATABASE_RAW_POOL_MAX`, default 4).
 */
export function getPool(): Pool | null {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return null;
  if (!rawPool) {
    const config = resolvePoolConfig(process.env, connectionString).pool;
    const rawMax = Number.parseInt(process.env.DATABASE_RAW_POOL_MAX ?? '', 10);
    rawPool = makePool(
      connectionString,
      'dockflow-raw',
      Number.isSafeInteger(rawMax) && rawMax > 0 ? rawMax : Math.min(config.max ?? 10, 4),
    );
  }
  return rawPool;
}

export async function checkDatabase(): Promise<'connected' | 'not-configured' | 'unreachable'> {
  if (!process.env.DATABASE_URL) return 'not-configured';
  try {
    const db = getDb();
    if (!db) return 'not-configured';
    await db.execute('select 1');
    return 'connected';
  } catch (error) {
    ignoreCaughtError(
      'check database in index',
      error,
      'database unreachable is the reported status',
    );
    return 'unreachable';
  }
}
