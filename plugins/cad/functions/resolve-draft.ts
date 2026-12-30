import type { CadAxis, CadDraftFeature } from '../cad-types';
import { type BBox, PULL_AXES, type ResolvedDraft, type Vec3 } from './modify';
import { axisIndex } from './modify-axis-index';
import { finite } from './modify-finite';

const axisVector = (axis: CadAxis, sign: 1 | -1): Vec3 => {
  const v: Vec3 = [0, 0, 0];
  v[axisIndex(axis)] = sign;
  return v;
};

export function resolveDraft(feature: Partial<CadDraftFeature>, bbox?: BBox): ResolvedDraft {
  const warnings: string[] = [];
  const pullAxis = PULL_AXES.includes(feature.pullAxis as CadAxis)
    ? (feature.pullAxis as CadAxis)
    : 'z';
  const angle = finite(feature.angle, 5);
  if (angle === 0) warnings.push('draft angle is zero; body unchanged by kernel error');
  if (Math.abs(angle) >= 89) warnings.push('draft angle must be within ±89 degrees');
  const split = feature.split === true;
  const angle2 = finite(feature.angle2, angle);
  if (split && Math.abs(angle2) >= 89) {
    warnings.push('second-side draft angle must be within ±89 degrees');
  }
  let partingOffset: number | null =
    feature.partingOffset === undefined ? null : finite(feature.partingOffset, 0);
  if (partingOffset === null && bbox) {
    partingOffset = bbox.min[axisIndex(pullAxis)];
  }
  if (bbox && partingOffset !== null) {
    const lo = bbox.min[axisIndex(pullAxis)];
    const hi = bbox.max[axisIndex(pullAxis)];
    if (partingOffset < lo || partingOffset > hi) {
      warnings.push('parting plane lies outside the body bounds');
    }
    if (split && (partingOffset <= lo || partingOffset >= hi)) {
      warnings.push('split draft needs the parting plane inside the body');
    }
  }
  return {
    pullAxis,
    pullDirection: axisVector(pullAxis, feature.flip ? -1 : 1),
    angle,
    angle2,
    split,
    partingOffset,
    warnings,
  };
}
