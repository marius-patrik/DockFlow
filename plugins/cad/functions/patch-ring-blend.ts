import type { CadPatchEdgeCondition } from '../cad-types';

/** Interior-ring blend toward the centre per edge condition. */
export function patchRingBlend(condition: CadPatchEdgeCondition): number {
  return condition === 'g2' ? 0.125 : condition === 'g1' ? 0.25 : 0.5;
}
