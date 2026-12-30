import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import * as authSchema from './auth-schema';
import { resolvePoolConfig } from './resolve-pool-config';
import { resolveReadTarget } from './resolve-read-target';
import * as appSchema from './schema';

const schema = { ...appSchema, ...authSchema };

let pool: Pool | undefined;
let database: NodePgDatabase<typeof schema> | undefined;
let replicaPool: Pool | undefined;
let replicaDatabase: NodePgDatabase<typeof schema> | undefined;

function makePool(connectionString: string, applicationName?: string): Pool {
  const config = resolvePoolConfig(process.env, connectionString).pool;
  const created = new Pool(
    applicationName ? { ...config, application_name: applicationName } : config,
  );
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
    pool = makePool(connectionString);
    database = drizzle(pool, { schema });
  }
  return database;
}

/**
 * Read path (database.md §19): replica when `DATABASE_REPLICA_URL`
 * is configured, primary for read-your-writes and by default.
 * Writes always go through `getDb()`.
 */
export function getReadDb(
  options: { readYourWrites?: boolean } = {},
): NodePgDatabase<typeof schema> | null {
  if (resolveReadTarget(process.env, options) === 'primary') return getDb();
  const connectionString = process.env.DATABASE_REPLICA_URL?.trim();
  if (!connectionString) return getDb();
  if (!replicaDatabase) {
    replicaPool = makePool(connectionString, 'dockflow-read');
    replicaDatabase = drizzle(replicaPool, { schema });
  }
  return replicaDatabase;
}

/** Raw pg pool for the database client; null when DATABASE_URL is unset. */
export function getPool(): Pool | null {
  if (!process.env.DATABASE_URL) return null;
  if (!database) getDb();
  return pool ?? null;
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
