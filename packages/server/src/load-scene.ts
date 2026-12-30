import { blenderScenes } from '@dockflow/client/db/schema';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { requireDb } from './require-db';

export async function loadScene(userId: string, id: number) {
  const db = requireDb();
  const [row] = await db
    .select()
    .from(blenderScenes)
    .where(and(eq(blenderScenes.id, id), eq(blenderScenes.userId, userId)))
    .limit(1);
  if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Scene not found' });
  return row;
}
