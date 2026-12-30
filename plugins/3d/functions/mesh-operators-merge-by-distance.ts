import { length } from './mesh-operators-length';
import { sub } from './mesh-operators-sub';
import type { BlenderMesh, Vec3 } from './scene-types';

export function mergeByDistance(mesh: BlenderMesh, threshold: number): BlenderMesh {
  const remap = new Map<number, number>();
  const vertices: Vec3[] = [];
  mesh.vertices.forEach((v, i) => {
    const existing = vertices.findIndex((kept) => length(sub(kept, v)) <= threshold);
    if (existing >= 0) {
      remap.set(i, existing);
    } else {
      remap.set(i, vertices.length);
      vertices.push([...v] as Vec3);
    }
  });
  const faces: number[][] = [];
  for (const face of mesh.faces) {
    const mapped = face.map((v) => remap.get(v) as number);
    const deduped = mapped.filter((v, i) => v !== mapped[(i + 1) % mapped.length]);
    if (new Set(deduped).size >= 3) faces.push(deduped);
  }
  return {
    vertices,
    faces,
    ...(mesh.shadeSmooth !== undefined ? { shadeSmooth: mesh.shadeSmooth } : {}),
  };
}
