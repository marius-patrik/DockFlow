import type { CadMeshAnalysis } from './import-types';
import { trianglePoints } from './triangle-points';

export function analyseMesh(positions: number[], indices: number[]): CadMeshAnalysis {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i + 2 < positions.length; i += 3) {
    for (let axis = 0; axis < 3; axis++) {
      const value = positions[i + axis] ?? 0;
      if (value < (min[axis] ?? 0)) min[axis] = value;
      if (value > (max[axis] ?? 0)) max[axis] = value;
    }
  }
  let volume = 0;
  let area = 0;
  let degenerate = 0;
  const centroid: [number, number, number] = [0, 0, 0];
  const edgeUse = new Map<string, number>();
  const triangles = Math.floor(indices.length / 3);
  for (let triangle = 0; triangle < triangles; triangle++) {
    const [a, b, c] = trianglePoints(positions, indices, triangle);
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const cx = uy * vz - uz * vy;
    const cy = uz * vx - ux * vz;
    const cz = ux * vy - uy * vx;
    const doubleArea = Math.hypot(cx, cy, cz);
    if (doubleArea < 1e-12) degenerate += 1;
    area += doubleArea / 2;
    const signed =
      (a[0] * (b[1] * c[2] - b[2] * c[1]) -
        a[1] * (b[0] * c[2] - b[2] * c[0]) +
        a[2] * (b[0] * c[1] - b[1] * c[0])) /
      6;
    volume += signed;
    for (let axis = 0; axis < 3; axis++) {
      centroid[axis] =
        (centroid[axis] ?? 0) + (signed * ((a[axis] ?? 0) + (b[axis] ?? 0) + (c[axis] ?? 0))) / 4;
    }
    for (let corner = 0; corner < 3; corner++) {
      const from = indices[triangle * 3 + corner] ?? 0;
      const to = indices[triangle * 3 + ((corner + 1) % 3)] ?? 0;
      const key = from < to ? `${from}:${to}` : `${to}:${from}`;
      edgeUse.set(key, (edgeUse.get(key) ?? 0) + 1);
    }
  }
  let openEdges = 0;
  for (const count of edgeUse.values()) if (count !== 2) openEdges += 1;
  if (Math.abs(volume) > 1e-12) {
    for (let axis = 0; axis < 3; axis++) centroid[axis] = (centroid[axis] ?? 0) / volume;
  } else {
    for (let axis = 0; axis < 3; axis++) {
      centroid[axis] = ((min[axis] ?? 0) + (max[axis] ?? 0)) / 2;
    }
  }
  return {
    vertices: Math.floor(positions.length / 3),
    triangles,
    bbox: { min, max },
    volumeMm3: volume,
    areaMm2: area,
    centroid,
    openEdges,
    degenerateTriangles: degenerate,
    watertight: triangles > 0 && openEdges === 0,
  };
}
