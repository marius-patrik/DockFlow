import type { BlenderMesh, BlenderUvMap, Vec2 } from '../scene-types';
import { faceNeighbours } from './face-neighbours';

/** Islands by UV connectivity: shared edge whose corner UVs match
 * on both faces (what packing/editing sees). */
export function uvIslands(mesh: BlenderMesh, map: BlenderUvMap): number[][] {
  const neighbours = faceNeighbours(mesh);
  const cornerUv = (face: number, vertex: number): Vec2 => {
    const corner = (mesh.faces[face] as number[]).indexOf(vertex);
    return map.uvs[face]?.[corner] ?? [0, 0];
  };
  const matches = (from: number, to: number, a: number, b: number) => {
    const pairs: Array<[Vec2, Vec2]> = [
      [cornerUv(from, a), cornerUv(to, a)],
      [cornerUv(from, b), cornerUv(to, b)],
    ];
    return pairs.every(([x, y]) => Math.abs(x[0] - y[0]) < 1e-6 && Math.abs(x[1] - y[1]) < 1e-6);
  };
  const seen = new Array<boolean>(mesh.faces.length).fill(false);
  const islands: number[][] = [];
  for (let start = 0; start < mesh.faces.length; start++) {
    if (seen[start]) continue;
    const island: number[] = [];
    const queue = [start];
    seen[start] = true;
    while (queue.length) {
      const face = queue.pop() as number;
      island.push(face);
      for (const neighbour of neighbours[face] ?? []) {
        if (seen[neighbour.face]) continue;
        if (matches(face, neighbour.face, neighbour.a, neighbour.b)) {
          seen[neighbour.face] = true;
          queue.push(neighbour.face);
        }
      }
    }
    islands.push(island.sort((x, y) => x - y));
  }
  return islands;
}
