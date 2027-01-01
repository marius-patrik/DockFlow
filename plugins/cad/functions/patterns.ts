/**
 * Patterns & mirror depth engine (Fusion parity §4, slice 30;
 * contract .agents/requirements/cad-patterns.md). Pure catalogue + instance
 * resolution shared by the panel, the cad.pattern.* procedures
 * (auto-MCP) and tests; the OCCT kernel re-derives geometry from
 * the same fields. Units are mm. Junk-tolerant: never throws.
 */

import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import type {
  CadMirrorFace,
  CadMirrorFeature,
  CadPatternComputeType,
  CadPatternFeature,
  CadPatternTargetType,
} from './cad-types';

export type { CadMirrorFace, CadPatternComputeType, CadPatternTargetType };

export type Vec3 = [number, number, number];

export const PATTERN_TYPES = ['rectangular', 'circular', 'path'] as const;
export const SPACING_TYPES = ['spacing', 'extent'] as const;
export const ORIENTATIONS = ['tangent', 'fixed'] as const;
export const TARGET_TYPES: CadPatternTargetType[] = ['feature', 'body', 'component'];
export const COMPUTE_TYPES: CadPatternComputeType[] = ['optimised', 'identical', 'adjust'];
export const MIRROR_FACES: CadMirrorFace[] = ['top', 'bottom', 'front', 'back', 'left', 'right'];

export function patternCatalogue() {
  return {
    patternTypes: PATTERN_TYPES,
    spacingTypes: SPACING_TYPES,
    orientations: ORIENTATIONS,
    targetTypes: TARGET_TYPES,
    computeTypes: COMPUTE_TYPES,
    mirrorFaces: MIRROR_FACES,
    originPlanes: ['XY', 'XZ', 'YZ'] as const,
    maxCountPerDirection: 100,
    maxInstances: 1000,
  };
}

const finite = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const vec = (value: unknown, fallback: Vec3): Vec3 =>
  Array.isArray(value) && value.length === 3
    ? [finite(value[0], fallback[0]), finite(value[1], fallback[1]), finite(value[2], fallback[2])]
    : fallback;

const length = (v: Vec3): number => Math.hypot(v[0], v[1], v[2]);

const unit = (v: Vec3, fallback: Vec3): Vec3 => {
  const len = length(v);
  return len > 1e-12 ? [v[0] / len, v[1] / len, v[2] / len] : fallback;
};

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (v: Vec3, s: number): Vec3 => [v[0] * s, v[1] * s, v[2] * s];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

export const ORIGIN_NORMALS: Record<string, Vec3> = {
  XY: [0, 0, 1],
  XZ: [0, 1, 0],
  YZ: [1, 0, 0],
};

export const FACE_NORMALS: Record<CadMirrorFace, Vec3> = {
  top: [0, 0, 1],
  bottom: [0, 0, -1],
  front: [0, -1, 0],
  back: [0, 1, 0],
  left: [-1, 0, 0],
  right: [1, 0, 0],
};

export interface ResolvedMirror {
  source: 'arbitrary' | 'face' | 'origin';
  planePoint: Vec3 | null;
  planeNormal: Vec3;
  face: CadMirrorFace | null;
  targetType: CadPatternTargetType;
  warnings: string[];
}

/** Effective mirror plane; face planes resolve their point in the kernel (bbox). */
export function resolveMirror(
  feature: PartialUndefined<CadMirrorFeature> & { plane?: string | undefined },
): ResolvedMirror {
  const warnings: string[] = [];
  const targetType = TARGET_TYPES.includes(feature.targetType as CadPatternTargetType)
    ? (feature.targetType as CadPatternTargetType)
    : 'body';
  if (feature.planeNormal !== undefined || feature.planePoint !== undefined) {
    const raw = vec(feature.planeNormal, [0, 0, 0]);
    if (length(raw) <= 1e-12) warnings.push('mirror plane normal is zero; using +Z');
    if (feature.face) warnings.push('arbitrary plane wins over face selection');
    return {
      source: 'arbitrary',
      planePoint: vec(feature.planePoint, [0, 0, 0]),
      planeNormal: unit(raw, [0, 0, 1]),
      face: null,
      targetType,
      warnings,
    };
  }
  if (feature.face && MIRROR_FACES.includes(feature.face)) {
    return {
      source: 'face',
      planePoint: null,
      planeNormal: FACE_NORMALS[feature.face],
      face: feature.face,
      targetType,
      warnings,
    };
  }
  const normal = ORIGIN_NORMALS[feature.plane ?? 'YZ'] ?? [1, 0, 0];
  const offset = finite(feature.offset, 0);
  return {
    source: 'origin',
    planePoint: scale(normal, offset),
    planeNormal: normal,
    face: null,
    targetType,
    warnings,
  };
}

export interface PatternInstance {
  index: number;
  translation: Vec3;
  rotationAxis: Vec3 | null;
  rotationAngleDeg: number;
  suppressed: boolean;
}

export interface ResolvedPattern {
  patternType: (typeof PATTERN_TYPES)[number];
  spacingType: (typeof SPACING_TYPES)[number];
  orientation: (typeof ORIENTATIONS)[number];
  targetType: CadPatternTargetType;
  computeType: CadPatternComputeType;
  instances: PatternInstance[];
  /** Instances actually placed (original included, suppressed excluded). */
  placedCount: number;
  warnings: string[];
}

const clampCount = (value: unknown, fallback: number, warnings: string[]): number => {
  const n = Math.round(finite(value, fallback));
  const clamped = Math.min(100, Math.max(1, n));
  if (clamped !== n) warnings.push(`count ${n} clamped to ${clamped}`);
  return clamped;
};

/** Arc-length stations along a polyline: point + unit tangent per station. */
export function pathStations(
  path: Vec3[],
  count: number,
  spacingType: 'spacing' | 'extent',
  spacing: number,
  extent: number,
): Array<{ point: Vec3; tangent: Vec3; distance: number }> {
  const points = (Array.isArray(path) ? path : [])
    .slice(0, 1000)
    .map((p) => vec(p, [0, 0, 0]))
    .filter((p, i, all) => i === 0 || length(sub(p, all[i - 1] as Vec3)) > 1e-12);
  if (points.length < 2 || count < 1) return [];
  const segments: Array<{ from: Vec3; to: Vec3; len: number; start: number }> = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1] as Vec3;
    const to = points[i] as Vec3;
    const len = length(sub(to, from));
    segments.push({ from, to, len, start: total });
    total += len;
  }
  const step =
    spacingType === 'extent'
      ? count > 1
        ? Math.max(0, extent) / (count - 1)
        : 0
      : Math.max(0, spacing);
  const stations = [];
  for (let i = 0; i < count; i++) {
    const distance = Math.min(i * step, total);
    const seg = segments.find((s) => distance <= s.start + s.len) ?? segments[segments.length - 1];
    if (!seg) break;
    const t = seg.len > 0 ? (distance - seg.start) / seg.len : 0;
    stations.push({
      point: add(seg.from, scale(sub(seg.to, seg.from), t)),
      tangent: unit(sub(seg.to, seg.from), [1, 0, 0]),
      distance,
    });
  }
  return stations;
}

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

/** Nested pattern: every inner instance repeated at every outer instance. */
export function composeInstances(
  outer: PatternInstance[],
  inner: PatternInstance[],
): PatternInstance[] {
  const composed: PatternInstance[] = [];
  for (const o of outer) {
    for (const i of inner) {
      composed.push({
        index: composed.length,
        translation: add(o.translation, i.translation),
        rotationAxis: i.rotationAxis ?? o.rotationAxis,
        rotationAngleDeg: o.rotationAngleDeg + i.rotationAngleDeg,
        suppressed: o.suppressed || i.suppressed,
      });
    }
  }
  return composed.slice(0, 1000);
}
