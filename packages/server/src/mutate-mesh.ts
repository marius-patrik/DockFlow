import type { BlenderMesh } from '@dockflow/client/lib/blender/scene-types';
import { meshStatistics } from '@dockflow/plugin-3d/functions/mesh-statistics';
import { multiresStatistics } from '@dockflow/plugin-3d/functions/multires-statistics';
import { paintStatistics } from '@dockflow/plugin-3d/functions/paint';
import { sculptStatistics } from '@dockflow/plugin-3d/functions/sculpt';
import { uvStatistics } from '@dockflow/plugin-3d/functions/uv-unwrap';
import { TRPCError } from '@trpc/server';
import { editableMesh } from './editable-mesh';
import { loadObject } from './load-object';
import { saveDocument } from './save-document';

export async function mutateMesh(
  userId: string,
  sceneId: number,
  objectId: string,
  apply: (mesh: BlenderMesh) => BlenderMesh,
) {
  const { document, object } = await loadObject(userId, sceneId, objectId);
  try {
    object.mesh = apply(editableMesh(object));
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: error instanceof Error ? error.message : 'Sculpt operator failed',
    });
  }
  const saved = await saveDocument(userId, sceneId, document);
  return {
    object,
    scene: saved,
    statistics: meshStatistics(object.mesh),
    sculpt: sculptStatistics(object.mesh),
    paint: paintStatistics(object.mesh),
    multires: multiresStatistics(object.mesh),
    uv: uvStatistics(object.mesh),
  };
}
