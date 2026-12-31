/**
 * Solid sweep orientation / twist / scale engine (Fusion parity §4:
 * "Sweep: orientation control (perpendicular, parallel, fixed twist)"
 * and "Sweep: twist angle along path, scale along path"). Pure
 * catalogue + station resolution shared by the panel, the
 * cad.solid.* procedures (auto-MCP) and tests; the OCCT kernel
 * (packages/server/src/cad/kernel.py `sweep_tool`) re-derives the
 * same stations and lofts the profile wire through them. Units are
 * mm / degrees. Junk-tolerant: never throws, warnings name the junk.
 *
 * Orientation semantics (profile frame = sketch frame, default XY):
 * - perpendicular: profile plane stays perpendicular to the path
 *   tangent; the frame is parallel-transported along the path, so a
 *   bend adds no spurious spin. `twistAngle` then rotates the
 *   profile about the tangent, distributed by arc length.
 * - parallel: profile keeps its original world orientation (plane
 *   parallel to the sketch plane) and only translates along the
 *   path; `twistAngle` still rotates it about the tangent.
 * - fixed-twist: like perpendicular, but the untwisted reference
 *   frame is re-derived per segment by the shortest arc from the
 *   sketch normal to the segment tangent (no transport history), so
 *   the twist rate per unit arc length is fixed regardless of bends
 *   earlier in the path.
 * `scaleEnd` scales the profile linearly by arc length from 1 at
 * the path start to `scaleEnd` at the path end (about the sketch
 * origin, which rides the path).
 */

import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import type { CadSweepFeature, CadSweepOrientation } from './cad-types';

export type { CadSweepOrientation };
export type Vec3 = [number, number, number];

export const SWEEP_ORIENTATIONS: CadSweepOrientation[] = [
  'perpendicular',
  'parallel',
  'fixed-twist',
];
export const MAX_SWEEP_TWIST_DEG = 3600;
export const MAX_SWEEP_SCALE_END = 100;
/** Station spacing cap for twist interpolation (kernel mirrors this). */
export const SWEEP_TWIST_STEP_DEG = 5;

export function solidSweepCatalogue() {
  return {
    orientations: SWEEP_ORIENTATIONS,
    maxTwistAngleDeg: MAX_SWEEP_TWIST_DEG,
    maxScaleEnd: MAX_SWEEP_SCALE_END,
    twistStepDeg: SWEEP_TWIST_STEP_DEG,
    defaults: { orientation: 'perpendicular', twistAngle: 0, scaleEnd: 1 },
  };
}

const finite = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const vec = (value: unknown, fallback: Vec3): Vec3 =>
  Array.isArray(value) && value.length === 3
    ? [finite(value[0], fallback[0]), finite(value[1], fallback[1]), finite(value[2], fallback[2])]
    : fallback;

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const length = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec3, fallback: Vec3): Vec3 => {
  const len = length(a);
  return len > 1e-12 ? mul(a, 1 / len) : fallback;
};

/** Rodrigues rotation of `v` about unit `axis` by `degrees`. */
export function rotateAbout(v: Vec3, axis: Vec3, degrees: number): Vec3 {
  const angle = (degrees * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return add(add(mul(v, cos), mul(cross(axis, v), sin)), mul(axis, dot(axis, v) * (1 - cos)));
}

/** Shortest-arc rotation taking unit `from` to unit `to`, applied to `v`. */
function shortestArc(v: Vec3, from: Vec3, to: Vec3): Vec3 {
  const axis = cross(from, to);
  const sin = length(axis);
  const cos = Math.max(-1, Math.min(1, dot(from, to)));
  if (sin < 1e-12) {
    if (cos > 0) return v;
    // Antiparallel: rotate 180° about any axis perpendicular to `from`.
    const helper: Vec3 = Math.abs(from[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    return rotateAbout(v, unit(cross(from, helper), [0, 0, 1]), 180);
  }
  return rotateAbout(v, mul(axis, 1 / sin), (Math.atan2(sin, cos) * 180) / Math.PI);
}

export interface SweepStation {
  point: Vec3;
  tangent: Vec3;
  /** Profile axes at this station (unit, before `scale`). */
  xAxis: Vec3;
  yAxis: Vec3;
  normal: Vec3;
  /** Arc-length fraction along the whole path, 0..1. */
  fraction: number;
  twistDeg: number;
  scale: number;
}

export interface ResolvedSweep {
  orientation: CadSweepOrientation;
  twistAngle: number;
  scaleEnd: number;
  totalLength: number;
  stations: SweepStation[];
  warnings: string[];
}

export type SweepInput = PartialUndefined<
  Pick<CadSweepFeature, 'path' | 'orientation' | 'twistAngle' | 'scaleEnd'>
> & {
  /** Sketch frame axes; defaults to the XY plane frame. */
  profileX?: Vec3 | undefined;
  profileY?: Vec3 | undefined;
  profileNormal?: Vec3 | undefined;
};

function normalizeSweepInput(input: SweepInput) {
  const warnings: string[] = [];
  const orientation: CadSweepOrientation = SWEEP_ORIENTATIONS.includes(
    input.orientation as CadSweepOrientation,
  )
    ? (input.orientation as CadSweepOrientation)
    : 'perpendicular';
  if (input.orientation !== undefined && orientation !== input.orientation) {
    warnings.push(`unknown sweep orientation: ${String(input.orientation)}`);
  }
  let twistAngle = finite(input.twistAngle, 0);
  if (Math.abs(twistAngle) > MAX_SWEEP_TWIST_DEG) {
    warnings.push(`sweep twist angle clamped to ±${MAX_SWEEP_TWIST_DEG} degrees`);
    twistAngle = Math.sign(twistAngle) * MAX_SWEEP_TWIST_DEG;
  }
  let scaleEnd = finite(input.scaleEnd, 1);
  if (scaleEnd <= 0 || scaleEnd > MAX_SWEEP_SCALE_END) {
    warnings.push(`sweep scaleEnd must be within (0, ${MAX_SWEEP_SCALE_END}]; using 1`);
    scaleEnd = 1;
  }
  const rawPath = Array.isArray(input.path) ? input.path : [];
  const points: Vec3[] = [];
  for (const point of rawPath) {
    const p = vec(point, [0, 0, 0]);
    if (points.length === 0 || length(sub(p, points[points.length - 1] as Vec3)) > 1e-12) {
      points.push(p);
    } else {
      warnings.push('sweep path has a zero-length segment; dropped');
    }
  }
  if (points.length < 2) warnings.push('sweep path needs at least two points');

  return { orientation, twistAngle, scaleEnd, points, warnings };
}

export function resolveSweep(input: SweepInput): ResolvedSweep {
  const { orientation, twistAngle, scaleEnd, points, warnings } = normalizeSweepInput(input);
  const profileX = unit(vec(input.profileX, [1, 0, 0]), [1, 0, 0]);
  const profileNormal = unit(vec(input.profileNormal, [0, 0, 1]), [0, 0, 1]);
  const profileY = unit(
    vec(input.profileY, cross(profileNormal, profileX)),
    cross(profileNormal, profileX),
  );

  const segments: Array<{ start: Vec3; tangent: Vec3; length: number; arcStart: number }> = [];
  let totalLength = 0;
  for (let i = 0; i + 1 < points.length; i += 1) {
    const start = points[i] as Vec3;
    const delta = sub(points[i + 1] as Vec3, start);
    const segLength = length(delta);
    segments.push({
      start,
      tangent: mul(delta, 1 / segLength),
      length: segLength,
      arcStart: totalLength,
    });
    totalLength += segLength;
  }

  const stations: SweepStation[] = [];
  // Parallel-transported reference frame (perpendicular mode).
  let transportedX: Vec3 | null = null;
  let transportedTangent: Vec3 | null = null;
  for (const segment of segments) {
    const steps = Math.max(
      1,
      Math.ceil((Math.abs(twistAngle) * (segment.length / totalLength)) / SWEEP_TWIST_STEP_DEG),
    );
    for (let step = 0; step <= steps; step += 1) {
      // Interior vertices get two stations (one per segment tangent),
      // except the very first point of later segments is that second
      // station — so only skip step 0 when it duplicates the frame too.
      const local = step / steps;
      const arc = segment.arcStart + segment.length * local;
      const fraction = totalLength > 0 ? arc / totalLength : 0;
      const twistDeg = twistAngle * fraction;
      let xAxis: Vec3;
      let yAxis: Vec3;
      let normal: Vec3;
      if (orientation === 'parallel') {
        xAxis = rotateAbout(profileX, segment.tangent, twistDeg);
        yAxis = rotateAbout(profileY, segment.tangent, twistDeg);
        normal = rotateAbout(profileNormal, segment.tangent, twistDeg);
      } else if (orientation === 'fixed-twist') {
        const baseX = shortestArc(profileX, profileNormal, segment.tangent);
        const baseY = shortestArc(profileY, profileNormal, segment.tangent);
        xAxis = rotateAbout(baseX, segment.tangent, twistDeg);
        yAxis = rotateAbout(baseY, segment.tangent, twistDeg);
        normal = segment.tangent;
      } else {
        if (transportedX === null || transportedTangent === null) {
          transportedX = shortestArc(profileX, profileNormal, segment.tangent);
        } else if (step === 0) {
          transportedX = shortestArc(transportedX, transportedTangent, segment.tangent);
        }
        transportedTangent = segment.tangent;
        const baseX = unit(
          sub(transportedX, mul(segment.tangent, dot(transportedX, segment.tangent))),
          profileX,
        );
        const baseY = cross(segment.tangent, baseX);
        xAxis = rotateAbout(baseX, segment.tangent, twistDeg);
        yAxis = rotateAbout(baseY, segment.tangent, twistDeg);
        normal = segment.tangent;
      }
      stations.push({
        point: add(segment.start, mul(segment.tangent, segment.length * local)),
        tangent: segment.tangent,
        xAxis,
        yAxis,
        normal,
        fraction,
        twistDeg,
        scale: 1 + (scaleEnd - 1) * fraction,
      });
    }
  }
  return { orientation, twistAngle, scaleEnd, totalLength, stations, warnings };
}
