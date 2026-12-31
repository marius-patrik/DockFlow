import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import type { CadPatternComputeType, CadPatternFeature, CadPatternTargetType } from './cad-types';
import { pathStations } from './path-stations';
import {
  COMPUTE_TYPES,
  PATTERN_TYPES,
  type PatternInstance,
  type ResolvedPattern,
  TARGET_TYPES,
  type Vec3,
} from './patterns';
import { add } from './patterns-add';
import { cross } from './patterns-cross';
import { finite } from './patterns-finite';
import { scale } from './patterns-scale';
import { sub } from './patterns-sub';
import { unit } from './patterns-unit';
import { vec } from './patterns-vec';

const clampCount = (value: unknown, fallback: number, warnings: string[]): number => {
  const n = Math.round(finite(value, fallback));
  const clamped = Math.min(100, Math.max(1, n));
  if (clamped !== n) warnings.push(`count ${n} clamped to ${clamped}`);
  return clamped;
};

/** Rotation taking +X onto the tangent (axis ⊥ both, angle between). */
function tangentRotation(tangent: Vec3): { axis: Vec3 | null; angleDeg: number } {
  const dot = Math.min(1, Math.max(-1, tangent[0]));
  const angleDeg = (Math.acos(dot) * 180) / Math.PI;
  if (angleDeg < 1e-9) return { axis: null, angleDeg: 0 };
  if (angleDeg > 180 - 1e-9) return { axis: [0, 0, 1], angleDeg: 180 };
  return { axis: unit(cross([1, 0, 0], tangent), [0, 0, 1]), angleDeg };
}

export function resolvePattern(feature: PartialUndefined<CadPatternFeature>): ResolvedPattern {
  const warnings: string[] = [];
  const patternType = PATTERN_TYPES.includes(feature.patternType as never)
    ? (feature.patternType as ResolvedPattern['patternType'])
    : 'rectangular';
  const spacingType = feature.spacingType === 'extent' ? 'extent' : 'spacing';
  const orientation = feature.orientation === 'fixed' ? 'fixed' : 'tangent';
  const targetType = TARGET_TYPES.includes(feature.targetType as CadPatternTargetType)
    ? (feature.targetType as CadPatternTargetType)
    : 'body';
  const computeType = COMPUTE_TYPES.includes(feature.computeType as CadPatternComputeType)
    ? (feature.computeType as CadPatternComputeType)
    : 'optimised';
  const suppressed = new Set(
    (Array.isArray(feature.suppressedInstances) ? feature.suppressedInstances : []).filter(
      (n) => Number.isInteger(n) && n >= 0,
    ),
  );
  const instances: PatternInstance[] = [];
  const push = (
    translation: Vec3,
    rotationAxis: Vec3 | null = null,
    rotationAngleDeg = 0,
  ): void => {
    const index = instances.length;
    instances.push({
      index,
      translation,
      rotationAxis,
      rotationAngleDeg,
      suppressed: index !== 0 && suppressed.has(index),
    });
  };

  if (patternType === 'rectangular') {
    const countsRaw = Array.isArray(feature.counts) ? feature.counts : [2, 1, 1];
    const counts: Vec3 = [
      clampCount(countsRaw[0], 2, warnings),
      clampCount(countsRaw[1], 1, warnings),
      clampCount(countsRaw[2], 1, warnings),
    ];
    const spacingRaw = vec(feature.spacing, [10, 10, 10]);
    const extentRaw = vec(feature.extent, [10, 10, 10]);
    const step: Vec3 = [0, 1, 2].map((i) =>
      spacingType === 'extent'
        ? (counts[i] as number) > 1
          ? (extentRaw[i] as number) / ((counts[i] as number) - 1)
          : 0
        : (spacingRaw[i] as number),
    ) as Vec3;
    if (spacingType === 'extent' && counts.some((c) => c === 1)) {
      warnings.push('extent with count 1 places a single instance in that direction');
    }
    const dirs = Array.isArray(feature.directions) ? feature.directions : [];
    const dir1 = unit(vec(dirs[0], [1, 0, 0]), [1, 0, 0]);
    const dir2 = unit(vec(dirs[1], [0, 1, 0]), [0, 1, 0]);
    for (let iz = 0; iz < counts[2]; iz++) {
      for (let iy = 0; iy < counts[1]; iy++) {
        for (let ix = 0; ix < counts[0]; ix++) {
          push(
            add(add(scale(dir1, ix * step[0]), scale(dir2, iy * step[1])), [0, 0, iz * step[2]]),
          );
        }
      }
    }
  } else if (patternType === 'circular') {
    const count = clampCount(feature.count, 4, warnings);
    const totalAngle = finite(feature.totalAngle, 360);
    const axisName = feature.axis === 'x' || feature.axis === 'y' ? feature.axis : 'z';
    const axis: Vec3 = axisName === 'x' ? [1, 0, 0] : axisName === 'y' ? [0, 1, 0] : [0, 0, 1];
    const step =
      Math.abs(totalAngle) >= 360 ? totalAngle / count : count > 1 ? totalAngle / (count - 1) : 0;
    for (let i = 0; i < count; i++) {
      push([0, 0, 0], i === 0 ? null : axis, i * step);
    }
  } else {
    const count = clampCount(feature.count, 4, warnings);
    const path = (Array.isArray(feature.path) ? feature.path : []) as Vec3[];
    if (path.length < 2) warnings.push('path pattern needs at least two path points');
    const stations = pathStations(
      path,
      count,
      spacingType,
      finite(feature.pathSpacing, 10),
      finite(feature.pathExtent, 30),
    );
    const origin = stations[0]?.point ?? [0, 0, 0];
    for (const station of stations) {
      if (orientation === 'tangent') {
        const rotation = tangentRotation(station.tangent);
        push(sub(station.point, origin), rotation.axis, rotation.angleDeg);
      } else {
        push(sub(station.point, origin));
      }
    }
    if (instances.length === 0) push([0, 0, 0]);
  }

  const capped = instances.slice(0, 1000);
  if (capped.length < instances.length) warnings.push('instances capped at 1000');
  return {
    patternType,
    spacingType,
    orientation,
    targetType,
    computeType,
    instances: capped,
    placedCount: capped.filter((i) => !i.suppressed).length,
    warnings,
  };
}
