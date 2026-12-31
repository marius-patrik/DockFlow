import type { BlenderSceneDocument } from '../scene-types';

export function meshOf(document: BlenderSceneDocument, objectId?: string) {
  const object = document.objects.find((entry) => entry.id === objectId);
  if (!object?.mesh) throw new Error('Skinning needs a mesh object');
  return object;
}
