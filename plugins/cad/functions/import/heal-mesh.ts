import { analyseMesh } from './analyse-mesh';
import type { CadHealReport } from './import-types';

/**
 * Heal a mesh for use as a base feature: weld coincident vertices
 * (stitching), drop degenerate triangles, flip inward shells.
 */
export function healMesh(
  positions: number[],
  indices: number[],
  toleranceMm = 1e-4,
): { positions: number[]; indices: number[]; report: CadHealReport } {
  const before = analyseMesh(positions, indices);
  const tolerance = Math.max(toleranceMm, 1e-9);
  const welded = new Map<string, number>();
  const remap: number[] = [];
  const outPositions: number[] = [];
  const vertexCount = Math.floor(positions.length / 3);
  for (let vertex = 0; vertex < vertexCount; vertex++) {
    const x = positions[vertex * 3] ?? 0;
    const y = positions[vertex * 3 + 1] ?? 0;
    const z = positions[vertex * 3 + 2] ?? 0;
    const key = `${Math.round(x / tolerance)},${Math.round(y / tolerance)},${Math.round(z / tolerance)}`;
    let target = welded.get(key);
    if (target === undefined) {
      target = outPositions.length / 3;
      welded.set(key, target);
      outPositions.push(x, y, z);
    }
    remap.push(target);
  }
  const outIndices: number[] = [];
  let dropped = 0;
  for (let triangle = 0; triangle * 3 + 2 < indices.length; triangle++) {
    const a = remap[indices[triangle * 3] ?? 0] ?? 0;
    const b = remap[indices[triangle * 3 + 1] ?? 0] ?? 0;
    const c = remap[indices[triangle * 3 + 2] ?? 0] ?? 0;
    if (a === b || b === c || a === c) {
      dropped += 1;
      continue;
    }
    outIndices.push(a, b, c);
  }
  let flipped = false;
  if (analyseMesh(outPositions, outIndices).volumeMm3 < 0) {
    for (let triangle = 0; triangle * 3 + 2 < outIndices.length; triangle++) {
      const swap = outIndices[triangle * 3 + 1] ?? 0;
      outIndices[triangle * 3 + 1] = outIndices[triangle * 3 + 2] ?? 0;
      outIndices[triangle * 3 + 2] = swap;
    }
    flipped = true;
  }
  const after = analyseMesh(outPositions, outIndices);
  return {
    positions: outPositions,
    indices: outIndices,
    report: {
      weldedVertices: vertexCount - outPositions.length / 3,
      droppedDegenerate: dropped,
      flippedShells: flipped,
      openEdgesBefore: before.openEdges,
      openEdgesAfter: after.openEdges,
    },
  };
}
