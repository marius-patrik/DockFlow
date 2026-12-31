import type { BlenderMesh } from '../scene-types';
import { edgeKey } from './edge-key';
import { faceNeighbours } from './face-neighbours';

/** Islands by topology: faces connected across non-seam edges. */
export function seamIslands(mesh: BlenderMesh, seams: Array<[number, number]>): number[][] {
  const seamSet = new Set(seams.map(([a, b]) => edgeKey(a, b)));
  const neighbours = faceNeighbours(mesh);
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
        if (seamSet.has(edgeKey(neighbour.a, neighbour.b))) continue;
        if (!seen[neighbour.face]) {
          seen[neighbour.face] = true;
          queue.push(neighbour.face);
        }
      }
    }
    islands.push(island.sort((x, y) => x - y));
  }
  return islands;
}
