import type { CadRecomputeResult } from '@dockflow/plugin-cad/functions/cad-types';

/** Bbox box mesh so renders still show the model envelope when the
 * kernel recompute is unavailable (warning carried to the caller). */
export function ensureRenderMesh(result: CadRecomputeResult): CadRecomputeResult {
  if (result.mesh.positions.length > 0) return result;
  const { min, max } = result.mass.bbox;
  const corners: Array<[number, number, number]> = [
    [min[0], min[1], min[2]],
    [max[0], min[1], min[2]],
    [max[0], max[1], min[2]],
    [min[0], max[1], min[2]],
    [min[0], min[1], max[2]],
    [max[0], min[1], max[2]],
    [max[0], max[1], max[2]],
    [min[0], max[1], max[2]],
  ];
  const faces: Array<[number, number, number, number]> = [
    [0, 1, 2, 3],
    [4, 7, 6, 5],
    [0, 4, 5, 1],
    [1, 5, 6, 2],
    [2, 6, 7, 3],
    [3, 7, 4, 0],
  ];
  const indices: number[] = [];
  for (const [a, b, c, d] of faces) indices.push(a, b, c, a, c, d);
  return { ...result, mesh: { positions: corners.flat(), indices } };
}
