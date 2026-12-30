import type { BlenderMesh, BlenderUvMap, Vec2, Vec3 } from '../scene-types';
import { edgeKey } from './edge-key';
import { flattenFace } from './flatten-face';
import { length3 } from './length3';
import { sub3 } from './sub3';
import { EPS, type FaceNeighbour } from './uv-unwrap-types';

/** Rigidly unfold one seam island: BFS across non-seam edges,
 * rotating each neighbour face around the shared edge into the
 * plane (distances to the edge endpoints preserved). */
export function unfoldIsland(
  mesh: BlenderMesh,
  island: number[],
  neighbours: FaceNeighbour[][],
  seamSet: Set<string>,
  map: BlenderUvMap,
) {
  const inIsland = new Set(island);
  const placedFaces = new Set<number>();
  const root = island[0] as number;
  const rootPlaced = flattenFace(mesh, mesh.faces[root] as number[]);
  const writeFace = (face: number, placed: Map<number, Vec2>) => {
    map.uvs[face] = (mesh.faces[face] as number[]).map(
      (vertex) => placed.get(vertex) ?? ([0, 0] as Vec2),
    );
    placedFaces.add(face);
  };
  writeFace(root, rootPlaced);
  const queue = [root];
  while (queue.length) {
    const face = queue.shift() as number;
    for (const neighbour of neighbours[face] ?? []) {
      if (!inIsland.has(neighbour.face) || placedFaces.has(neighbour.face)) continue;
      if (seamSet.has(edgeKey(neighbour.a, neighbour.b))) continue;
      const cornerOf = (f: number, vertex: number) => (mesh.faces[f] as number[]).indexOf(vertex);
      const uvA = map.uvs[face]?.[cornerOf(face, neighbour.a)] as Vec2;
      const uvB = map.uvs[face]?.[cornerOf(face, neighbour.b)] as Vec2;
      const edge: Vec2 = [uvB[0] - uvA[0], uvB[1] - uvA[1]];
      const edgeLength = Math.hypot(edge[0], edge[1]) || EPS;
      const along: Vec2 = [edge[0] / edgeLength, edge[1] / edgeLength];
      const perp: Vec2 = [-along[1], along[0]];
      // Current face centroid side; the unfolded neighbour lands on
      // the opposite side of the shared edge.
      const centroid: Vec2 = [0, 0];
      for (const uv of map.uvs[face] ?? []) {
        centroid[0] += uv[0];
        centroid[1] += uv[1];
      }
      const count = (mesh.faces[face] as number[]).length;
      centroid[0] /= count;
      centroid[1] /= count;
      const side =
        Math.sign(edge[0] * (centroid[1] - uvA[1]) - edge[1] * (centroid[0] - uvA[0])) || 1;
      const posA = mesh.vertices[neighbour.a] as Vec3;
      const posB = mesh.vertices[neighbour.b] as Vec3;
      const placed = new Map<number, Vec2>();
      placed.set(neighbour.a, uvA);
      placed.set(neighbour.b, uvB);
      for (const vertex of mesh.faces[neighbour.face] as number[]) {
        if (placed.has(vertex)) continue;
        const pos = mesh.vertices[vertex] as Vec3;
        const distA = length3(sub3(pos, posA));
        const distB = length3(sub3(pos, posB));
        const x = (distA * distA - distB * distB + edgeLength * edgeLength) / (2 * edgeLength);
        const h = Math.sqrt(Math.max(0, distA * distA - x * x));
        placed.set(vertex, [
          uvA[0] + along[0] * x - perp[0] * h * side,
          uvA[1] + along[1] * x - perp[1] * h * side,
        ]);
      }
      writeFace(neighbour.face, placed);
      queue.push(neighbour.face);
    }
  }
  // Faces unreachable through non-seam edges inside the island
  // (non-manifold) flatten independently.
  for (const face of island) {
    if (!placedFaces.has(face)) writeFace(face, flattenFace(mesh, mesh.faces[face] as number[]));
  }
}
