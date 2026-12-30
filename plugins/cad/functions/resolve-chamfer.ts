import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import type { CadChamferFeature, CadChamferMode } from './cad-types';
import { CHAMFER_MODES, type ResolvedChamfer } from './dress-up';
import { finite } from './dress-up-finite';
import { positive } from './dress-up-positive';

export function resolveChamfer(
  feature: PartialUndefined<CadChamferFeature> & { distance: number },
): ResolvedChamfer {
  const warnings: string[] = [];
  const mode: CadChamferMode = CHAMFER_MODES.includes(feature.mode as CadChamferMode)
    ? (feature.mode as CadChamferMode)
    : feature.distance2 !== undefined
      ? 'two-distance'
      : 'equal';
  let distance = positive(feature.distance, 1);
  if (!(finite(feature.distance, 0) > 0)) {
    warnings.push('chamfer distance must be positive; using 1');
  }
  let distance2 = distance;
  if (mode === 'two-distance') {
    distance2 = positive(feature.distance2, distance);
    if (feature.distance2 === undefined) {
      warnings.push('two-distance chamfer without distance2; using equal');
    }
  } else if (mode === 'distance-angle') {
    const angle = finite(feature.angleDeg, 45);
    const clamped = Math.min(89, Math.max(1, angle));
    if (clamped !== angle) warnings.push('chamfer angle clamped to 1..89');
    distance2 = distance * Math.tan((clamped * Math.PI) / 180);
  }
  const flip = feature.flip === true;
  if (flip) [distance, distance2] = [distance2, distance];
  return {
    mode,
    distance,
    distance2,
    angleDeg: (Math.atan2(distance2, distance) * 180) / Math.PI,
    flip,
    tangentChain: feature.tangentChain === true,
    warnings,
  };
}
