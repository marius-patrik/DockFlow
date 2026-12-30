import type { meshOf } from './mesh-of';

export function ensurePaint(object: ReturnType<typeof meshOf>) {
  if (!object.mesh) throw new Error('Skinning needs a mesh object');
  if (!object.mesh.paint) object.mesh.paint = { vertexGroups: [], palettes: [] };
  return object.mesh.paint;
}
