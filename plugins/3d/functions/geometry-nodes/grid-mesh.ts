import type { BlenderMesh, Vec3 } from '../scene-types';

export function gridMesh(size: Vec3, vx: number, vy: number): BlenderMesh {
  const nx = Math.max(2, Math.min(256, Math.floor(vx)));
  const ny = Math.max(2, Math.min(256, Math.floor(vy)));
  const vertices: Vec3[] = [];
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++)
      vertices.push([
        (i / (nx - 1) - 0.5) * size[0],
        0,
        (j / (ny - 1) - 0.5) * size[2] || (j / (ny - 1) - 0.5) * size[1],
      ]);
  const faces: number[][] = [];
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i;
      faces.push([a, a + nx, a + nx + 1, a + 1]);
    }
  return { vertices, faces };
}
