import type { CadRuledDirectionType, CadRuledSurfaceFeature } from '../cad-types';
import { cleanPolyline } from './clean-polyline';
import { resamplePolyline } from './resample-polyline';
import { samplePolyline } from './sample-polyline';
import { type ResolvedRuled, RULED_DIRECTION_TYPES, type Vec3 } from './surfaces';
import { add } from './surfaces-add';
import { finite } from './surfaces-finite';
import { isVec } from './surfaces-is-vec';
import { scale } from './surfaces-scale';
import { unit } from './surfaces-unit';

export function resolveRuled(feature: Partial<CadRuledSurfaceFeature>): ResolvedRuled {
  const warnings: string[] = [];
  const edgeA = cleanPolyline(feature.edgeA);
  let edgeB = cleanPolyline(feature.edgeB);
  if (edgeA.length < 2) warnings.push('ruled surface edge A needs at least two points');
  if (edgeB.length < 2) warnings.push('ruled surface edge B needs at least two points');
  const directionType = RULED_DIRECTION_TYPES.includes(
    feature.directionType as CadRuledDirectionType,
  )
    ? (feature.directionType as CadRuledDirectionType)
    : 'normal';
  const count = Math.max(edgeA.length, edgeB.length, 2);
  const a = resamplePolyline(edgeA, count);
  let b = resamplePolyline(edgeB, count);
  if (directionType === 'tangent') {
    const shift = Math.min(0.9, Math.max(0, finite(feature.tangentShift, 0.25)));
    if (shift !== finite(feature.tangentShift, 0.25)) {
      warnings.push('tangent shift clamped to 0..0.9');
    }
    b = a.map((_, i) => samplePolyline(edgeB, Math.min(1, i / (count - 1) + shift)));
  } else if (directionType === 'sweep') {
    const direction = unit(isVec(feature.direction) ? feature.direction : [0, 0, 1], [0, 0, 1]);
    const distance = finite(feature.distance, 10);
    if (distance === 0) warnings.push('sweep distance is zero; edge B unchanged');
    edgeB = edgeB.map((p) => add(p, scale(direction, distance)));
    b = resamplePolyline(edgeB, count);
  }
  return {
    directionType,
    rulings: a.map((point, i) => [point, b[i] as Vec3]),
    edgeA: a,
    edgeB: b,
    warnings,
  };
}
