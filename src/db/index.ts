import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as authSchema from './auth-schema';
import * as appSchema from './schema';

const schema = { ...appSchema, ...authSchema };

function envInt(name: string, fallback: number): number {
  const parsed = Number.parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

let pool: Pool | undefined;
let database: NodePgDatabase<typeof schema> | undefined;

export function getDb(): NodePgDatabase<typeof schema> | null {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return null;
  if (!database) {
    pool = new Pool({
      connectionString,
      // Bounded pool + fail-fast acquisition + server-side timeouts so one
      // stuck query cannot pin a connection (.agents/notes/plans/database-design.md).
      // Env-tunable; behind PgBouncer (transaction mode) keep max small.
      max: envInt('DATABASE_POOL_MAX', 10),
      idleTimeoutMillis: envInt('DATABASE_POOL_IDLE_MS', 30_000),
      connectionTimeoutMillis: envInt('DATABASE_POOL_CONNECT_MS', 5_000),
      // Identifies app connections in pg_stat_activity (parity §21);
      // migrator/panel connections set their own names.
      application_name: process.env.DATABASE_APPLICATION_NAME?.trim() || 'dockflow-app',
      statement_timeout: envInt('DATABASE_STATEMENT_TIMEOUT_MS', 30_000),
      idle_in_transaction_session_timeout: envInt('DATABASE_IDLE_TX_TIMEOUT_MS', 60_000),
    });
    // Idle-client errors (DB restart, connection terminated) are emitted
    // on the pool; unhandled they crash the API process.
    pool.on('error', (error) => {
      console.error('[db] pool idle client error:', error.message);
    });
    database = drizzle(pool, { schema });
  }
  return database;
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
  } catch {
    return 'unreachable';
  }
}
