import { vertexAt } from './vertex-at';

/**
 * Refinement: midpoint-subdivide every triangle with an edge longer
 * than `maxEdgeMm` until the bound holds (or the triangle cap /
 * iteration cap is hit, reported via `capped`).
 */
export function subdivideMeshToMaxEdge(
  positions: number[],
  indices: number[],
  maxEdgeMm: number,
  maxTriangles = 2_000_000,
): { positions: number[]; indices: number[]; capped: boolean } {
  if (!(maxEdgeMm > 0)) return { positions, indices, capped: false };
  let currentPositions = positions;
  let currentIndices = indices;
  for (let iteration = 0; iteration < 10; iteration++) {
    const edgeLength = (a: number, b: number) => {
      const pa = vertexAt(currentPositions, a);
      const pb = vertexAt(currentPositions, b);
      return Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]);
    };
    let needsSplit = false;
    for (let i = 0; i < currentIndices.length; i += 3) {
      const [a, b, c] = [
        currentIndices[i] ?? 0,
        currentIndices[i + 1] ?? 0,
        currentIndices[i + 2] ?? 0,
      ];
      if (
        edgeLength(a, b) > maxEdgeMm ||
        edgeLength(b, c) > maxEdgeMm ||
        edgeLength(c, a) > maxEdgeMm
      ) {
        needsSplit = true;
        break;
      }
    }
    if (!needsSplit) return { positions: currentPositions, indices: currentIndices, capped: false };
    if (currentIndices.length / 3 >= maxTriangles) {
      return { positions: currentPositions, indices: currentIndices, capped: true };
    }
    const nextPositions = [...currentPositions];
    const midpointCache = new Map<string, number>();
    const midpoint = (a: number, b: number): number => {
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      const cached = midpointCache.get(key);
      if (cached !== undefined) return cached;
      const pa = vertexAt(currentPositions, a);
      const pb = vertexAt(currentPositions, b);
      nextPositions.push((pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, (pa[2] + pb[2]) / 2);
      const index = nextPositions.length / 3 - 1;
      midpointCache.set(key, index);
      return index;
    };
    const nextIndices: number[] = [];
    for (let i = 0; i < currentIndices.length; i += 3) {
      const [a, b, c] = [
        currentIndices[i] ?? 0,
        currentIndices[i + 1] ?? 0,
        currentIndices[i + 2] ?? 0,
      ];
      const long =
        edgeLength(a, b) > maxEdgeMm ||
        edgeLength(b, c) > maxEdgeMm ||
        edgeLength(c, a) > maxEdgeMm;
      if (!long) {
        nextIndices.push(a, b, c);
        continue;
      }
      const ab = midpoint(a, b);
      const bc = midpoint(b, c);
      const ca = midpoint(c, a);
      nextIndices.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
    currentPositions = nextPositions;
    currentIndices = nextIndices;
  }
  return { positions: currentPositions, indices: currentIndices, capped: true };
}
