import { dbConnections } from '@dockflow/client/db/schema';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { requireDb } from '../require-db';
import type { ConnectionRow } from './connection-row';

export async function ownedConnection(userId: string, id: number): Promise<ConnectionRow> {
  const db = requireDb();
  const [row] = await db
    .select()
    .from(dbConnections)
    .where(and(eq(dbConnections.id, id), eq(dbConnections.userId, userId)))
    .limit(1);
  if (!row) {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Connection not found' });
  }
  return row;
}
