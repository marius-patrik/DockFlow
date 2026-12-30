import { getDb } from '@dockflow/client/db/index';
import { TRPCError } from '@trpc/server';

export function requireDb() {
  const db = getDb();
  if (!db) {
    throw new TRPCError({
      code: 'SERVICE_UNAVAILABLE',
      message: 'DATABASE_URL is not configured',
    });
  }
  return db;
}
