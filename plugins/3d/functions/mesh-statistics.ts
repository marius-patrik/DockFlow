import type { MeshStatistics } from './mesh-operators';
import { length } from './mesh-operators-length';
import { signedVolume } from './mesh-operators-signed-volume';
import { sub } from './mesh-operators-sub';
import type { BlenderMesh, Vec3 } from './scene-types';

const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

export function meshStatistics(mesh: BlenderMesh): MeshStatistics {
  const edgeUse = new Map<string, number>();
  const used = new Set<number>();
  let area = 0;
  let triangles = 0;
  let ngons = 0;
  for (const face of mesh.faces) {
    triangles += face.length - 2;
    if (face.length > 4) ngons++;
    const a = mesh.vertices[face[0] as number] as Vec3;
    for (let i = 1; i < face.length - 1; i++) {
      const b = mesh.vertices[face[i] as number] as Vec3;
      const c = mesh.vertices[face[i + 1] as number] as Vec3;
      area += length(cross(sub(b, a), sub(c, a))) / 2;
    }
    for (let i = 0; i < face.length; i++) {
      const from = face[i] as number;
      const to = face[(i + 1) % face.length] as number;
      used.add(from);
      const key = from < to ? `${from}-${to}` : `${to}-${from}`;
      edgeUse.set(key, (edgeUse.get(key) ?? 0) + 1);
    }
  }
  return {
    vertices: mesh.vertices.length,
    edges: edgeUse.size,
    faces: mesh.faces.length,
    triangles,
    ngons,
    area,
    volume: Math.abs(signedVolume(mesh)),
    nonManifoldEdges: [...edgeUse.values()].filter((count) => count !== 2).length,
    looseVertices: mesh.vertices.length - used.size,
  };
}
