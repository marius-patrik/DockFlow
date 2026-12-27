import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as authSchema from './auth-schema';
import * as appSchema from './schema';

const schema = { ...appSchema, ...authSchema };

let pool: Pool | undefined;
let database: NodePgDatabase<typeof schema> | undefined;

export function getDb(): NodePgDatabase<typeof schema> | null {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return null;
  if (!database) {
    pool = new Pool({ connectionString });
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
