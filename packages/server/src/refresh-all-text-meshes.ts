import type { BlenderSceneDocument } from '@dockflow/client/lib/blender/scene-types';
import { refreshTextMesh } from './refresh-text-mesh';

export async function refreshAllTextMeshes(document: BlenderSceneDocument): Promise<void> {
  for (const object of document.objects) await refreshTextMesh(document, object);
}
