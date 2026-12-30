import type { BlenderSceneDocument } from '@dockflow/client/lib/blender/scene-types';
import { TRPCError } from '@trpc/server';
import { loadScene } from './load-scene';

export async function loadObject(userId: string, sceneId: number, objectId: string) {
  const row = await loadScene(userId, sceneId);
  const document = row.document as BlenderSceneDocument;
  const object = document.objects.find((o) => o.id === objectId);
  if (!object) throw new TRPCError({ code: 'NOT_FOUND', message: 'Object not found' });
  return { document, object };
}
