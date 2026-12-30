import { faceNormal } from '../face-normal';
import type { BlenderMesh } from '../scene-types';
import { clamp } from './clamp';
import { dot3 } from './dot3';
import { edgeKey } from './edge-key';
import { faceNeighbours } from './face-neighbours';
import { uvIslands } from './uv-islands';
import type { UvSeamOperator } from './uv-unwrap-types';
import { withUv } from './with-uv';

export function applyUvSeamOperator(
  mesh: BlenderMesh,
  operator: UvSeamOperator,
  options: {
    edges?: Array<[number, number]> | undefined;
    angleLimitDeg?: number | undefined;
  } = {},
): BlenderMesh {
  const { result, data, map } = withUv(mesh);
  const seamSet = new Set(data.seams.map(([a, b]) => edgeKey(a, b)));
  const validEdges = new Set<string>();
  for (const face of result.faces)
    for (let i = 0; i < face.length; i++)
      validEdges.add(edgeKey(face[i] as number, face[(i + 1) % face.length] as number));
  switch (operator) {
    case 'mark':
      for (const [a, b] of options.edges ?? [])
        if (validEdges.has(edgeKey(a, b))) seamSet.add(edgeKey(a, b));
      break;
    case 'clear':
      for (const [a, b] of options.edges ?? []) seamSet.delete(edgeKey(a, b));
      break;
    case 'clearAll':
      seamSet.clear();
      break;
    case 'fromSharp': {
      const limit = ((options.angleLimitDeg ?? 30) * Math.PI) / 180;
      const neighbours = faceNeighbours(result);
      neighbours.forEach((list, face) => {
        const normal = faceNormal(result, result.faces[face] as number[]);
        for (const neighbour of list) {
          const other = faceNormal(result, result.faces[neighbour.face] as number[]);
          if (Math.acos(clamp(dot3(normal, other), -1, 1)) > limit)
            seamSet.add(edgeKey(neighbour.a, neighbour.b));
        }
      });
      break;
    }
    case 'fromUvIslands': {
      const islands = uvIslands(result, map);
      const islandOf = new Map<number, number>();
      islands.forEach((island, index) => {
        for (const face of island) islandOf.set(face, index);
      });
      faceNeighbours(result).forEach((list, face) => {
        for (const neighbour of list)
          if (islandOf.get(face) !== islandOf.get(neighbour.face))
            seamSet.add(edgeKey(neighbour.a, neighbour.b));
      });
      break;
    }
  }
  data.seams = [...seamSet]
    .map((key) => key.split('-').map(Number) as [number, number])
    .sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  return result;
}
