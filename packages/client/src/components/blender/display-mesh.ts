import { primitiveMesh } from '@/lib/blender/primitive-mesh';
import type { BlenderMesh, BlenderObject } from '@/lib/blender/scene-types';

/** Editable mesh for display: the object's own mesh, or its primitive
 * materialised locally until the first operator persists it. */
export function displayMesh(object: BlenderObject): BlenderMesh | null {
  if (object.mesh) return object.mesh;
  if (object.kind === 'primitive' && object.primitive) return primitiveMesh(object.primitive);
  return null;
}
