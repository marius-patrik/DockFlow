import { num } from './num';
import { pointInMesh } from './point-in-mesh';
import { CORNERS, type Grid } from './simulation-types';

export function buildGrid(
  mesh: { positions: number[]; indices: number[] },
  divisions: number,
): Grid {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < mesh.positions.length; i += 3) {
    for (let a = 0; a < 3; a++) {
      min[a] = Math.min(num(min, a), num(mesh.positions, i + a));
      max[a] = Math.max(num(max, a), num(mesh.positions, i + a));
    }
  }
  const extent = max.map((v, a) => Math.max(v - num(min, a), 1e-6));
  const longest = Math.max(...extent);
  const counts = extent.map((e) => Math.max(2, Math.round((divisions * e) / longest)));
  const [nx = 2, ny = 2, nz = 2] = counts;
  const size: [number, number, number] = [
    num(extent, 0) / nx,
    num(extent, 1) / ny,
    num(extent, 2) / nz,
  ];
  const nodeId = new Int32Array((nx + 1) * (ny + 1) * (nz + 1)).fill(-1);
  const gridIndex = (i: number, j: number, k: number) => i + (nx + 1) * (j + (ny + 1) * k);
  const elements: number[][] = [];
  const elementCentres: Array<[number, number, number]> = [];
  const positions: number[] = [];
  const ensureNode = (i: number, j: number, k: number) => {
    const g = gridIndex(i, j, k);
    if (num(nodeId, g) < 0) {
      nodeId[g] = positions.length / 3;
      positions.push(min[0] + i * size[0], min[1] + j * size[1], min[2] + k * size[2]);
    }
    return num(nodeId, g);
  };
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const centre: [number, number, number] = [
          min[0] + (i + 0.5) * size[0],
          min[1] + (j + 0.5) * size[1],
          min[2] + (k + 0.5) * size[2],
        ];
        if (!pointInMesh(centre, mesh.positions, mesh.indices)) continue;
        const nodes: number[] = [];
        for (const [di, dj, dk] of CORNERS) nodes.push(ensureNode(i + di, j + dj, k + dk));
        elements.push(nodes);
        elementCentres.push(centre);
      }
  if (elements.length === 0)
    throw new Error('simulation mesh is empty: no element centre inside the body');
  return {
    nx,
    ny,
    nz,
    min,
    size,
    elements,
    elementCentres,
    nodePos: Float64Array.from(positions),
    nodeId,
  };
}
