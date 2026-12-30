import { blenderScenes } from '@dockflow/client/db/schema';
import type { BlenderSceneDocument } from '@dockflow/client/lib/blender/scene-types';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { requireDb } from './require-db';
import { toClient } from './to-client';

export async function saveDocument(userId: string, id: number, document: BlenderSceneDocument) {
  const db = requireDb();
  const [row] = await db
    .update(blenderScenes)
    .set({ document, updatedAt: new Date() })
    .where(and(eq(blenderScenes.id, id), eq(blenderScenes.userId, userId)))
    .returning();
  if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Scene not found' });
  return toClient(row);
}
