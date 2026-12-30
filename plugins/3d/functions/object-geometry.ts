import { PRIMITIVE_ESTIMATE } from './performance';
import type { BlenderObject } from './scene-types';

/** Per-object geometry counts: real mesh data, primitive estimates. */
export function objectGeometry(object: BlenderObject): {
  vertices: number;
  faces: number;
  triangles: number;
  bytes: number;
  signature: string;
} {
  if (object.mesh) {
    const vertices = object.mesh.vertices.length;
    const faces = object.mesh.faces.length;
    const triangles = object.mesh.faces.reduce(
      (sum, face) => sum + Math.max(0, face.length - 2),
      0,
    );
    // Position+normal+uv per vertex, 3 uint32 indices per triangle.
    const bytes = vertices * 32 + triangles * 12;
    let checksum = 0;
    for (const v of object.mesh.vertices) checksum += v[0] * 3 + v[1] * 5 + v[2] * 7;
    return {
      vertices,
      faces,
      triangles,
      bytes,
      signature: `mesh:${vertices}:${faces}:${checksum.toFixed(3)}`,
    };
  }
  if (object.kind === 'primitive' && object.primitive) {
    const est = PRIMITIVE_ESTIMATE[object.primitive] ?? { vertices: 0, triangles: 0 };
    return {
      vertices: est.vertices,
      faces: est.triangles,
      triangles: est.triangles,
      bytes: est.vertices * 32 + est.triangles * 12,
      signature: `primitive:${object.primitive}`,
    };
  }
  if (object.assetId) {
    return { vertices: 0, faces: 0, triangles: 0, bytes: 0, signature: `asset:${object.assetId}` };
  }
  return { vertices: 0, faces: 0, triangles: 0, bytes: 0, signature: `empty:${object.id}` };
}
