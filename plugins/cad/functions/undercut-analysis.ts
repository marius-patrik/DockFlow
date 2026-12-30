import { faceNormal } from './viewport-interaction-face-normal';
import type { CadVec3 } from './viewport-types';

/** Undercut / accessibility vs mould pull direction. */
export function undercutAnalysis(
  positions: number[],
  indices: number[],
  pullDirection: CadVec3,
  minDraftDegrees = 1,
): {
  faceCount: number;
  undercutFaces: number[];
  lowDraftFaces: number[];
  accessiblePercent: number;
} {
  const pullLength = Math.hypot(...pullDirection) || 1;
  const pull = pullDirection.map((v) => v / pullLength);
  const undercutFaces: number[] = [];
  const lowDraftFaces: number[] = [];
  let face = 0;
  for (let i = 0; i + 2 < indices.length; i += 3, face++) {
    const normal = faceNormal(positions, indices[i] ?? 0, indices[i + 1] ?? 0, indices[i + 2] ?? 0);
    const dot =
      normal[0] * (pull[0] ?? 0) + normal[1] * (pull[1] ?? 0) + normal[2] * (pull[2] ?? 0);
    const draftDegrees = 90 - (Math.acos(Math.max(-1, Math.min(1, Math.abs(dot)))) * 180) / Math.PI;
    if (dot < -Math.sin((minDraftDegrees * Math.PI) / 180)) undercutFaces.push(face);
    else if (draftDegrees < minDraftDegrees) lowDraftFaces.push(face);
  }
  return {
    faceCount: face,
    undercutFaces,
    lowDraftFaces,
    accessiblePercent: face === 0 ? 100 : ((face - undercutFaces.length) / face) * 100,
  };
}
