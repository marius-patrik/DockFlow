import type { BlenderMesh, Vec3 } from '../scene-types';

export function circleMesh(count: number, radius: number): BlenderMesh {
  const n = Math.max(3, Math.min(1024, Math.floor(count)));
  const vertices: Vec3[] = Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    return [Math.cos(t) * radius, 0, Math.sin(t) * radius] as Vec3;
  });
  return { vertices, faces: [vertices.map((_, i) => i)] };
}
