import { primitiveMesh } from '../primitive-mesh';
import type { BlenderMesh, BlenderObject } from '../scene-types';

export function objectMesh(object: BlenderObject): BlenderMesh | null {
  if (object.mesh) return object.mesh;
  if (object.kind === 'primitive' && object.primitive) return primitiveMesh(object.primitive);
  return null;
}
