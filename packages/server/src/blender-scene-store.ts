import { blenderScenes } from '@dockflow/client/db/schema';
import type { BlenderSceneDocument } from '@dockflow/plugin-3d/functions/scene-types';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { blenderScenes } from './db/schema';
import { requireDb } from './procedure';

/** Scene persistence helpers shared by the blender router and the
 * per-data-type procedure modules (curve/metaball), extracted so the
 * router stays under the file-length ratchet. */

export function toClient(row: typeof blenderScenes.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    document: row.document as BlenderSceneDocument,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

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

export function uniqueName(document: BlenderSceneDocument, base: string): string {
  const names = new Set(document.objects.map((o) => o.name));
  if (!names.has(base)) return base;
  for (let i = 1; ; i++) {
    const candidate = `${base}.${String(i).padStart(3, '0')}`;
    if (!names.has(candidate)) return candidate;
  }
}

export async function loadObject(userId: string, sceneId: number, objectId: string) {
  const row = await loadScene(userId, sceneId);
  const document = row.document as BlenderSceneDocument;
  const object = document.objects.find((o) => o.id === objectId);
  if (!object) throw new TRPCError({ code: 'NOT_FOUND', message: 'Object not found' });
  return { document, object };
}
