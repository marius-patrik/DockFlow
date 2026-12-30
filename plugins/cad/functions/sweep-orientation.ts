/**
 * Solid sweep orientation / twist / scale engine (Fusion parity §4,
 * .agents/notes/requirements/fusion360.md "Sweep: orientation control
 * (perpendicular, parallel, fixed twist)" and "Sweep: twist angle
 * along path, scale along path"). Pure: given a profile polyline and
 * a path polyline, produce the section polyline at every path station
 * for the kernel to loft. Units are mm, angles degrees.
 *
 * Orientation modes:
 * - `perpendicular`: the profile is carried in a parallel-transport
 *   frame, so its plane stays perpendicular to the path tangent
 *   without the flips a Frenet frame makes at inflections or on
 *   straight runs. Profile offsets are decomposed in the initial
 *   frame and re-expressed in each station frame, so a profile that
 *   starts perpendicular to the path stays perpendicular.
 * - `parallel`: profile offsets stay fixed in world space; sections
 *   are pure translations of the profile (the behaviour
 *   `sweepSections` in surfaces.ts already gives surface sweeps).
 * - `fixed-twist`: like `perpendicular`, but the twist angle is held
 *   fixed at `twistDeg` at every station instead of ramping from 0.
 *
 * In `perpendicular`/`parallel` modes `twistDeg` is the total twist,
 * ramped linearly by arc length and applied as a rotation of each
 * section about its station tangent. Scale is likewise interpolated
 * by arc length, either from `scaleStart` to `scaleEnd` or through
 * piecewise-linear `scaleStops` (which win when supplied), applied
 * about the station point. The profile origin defaults to the first
 * profile point, matching `sweepSections`; pass `origin` to scale /
 * rotate about e.g. the profile centroid instead.
 *
 * Junk-tolerant: never throws. Degenerate profile/path yields no
 * sections plus a named warning; non-positive scales are clamped.
 */
import { cleanPolyline, type Vec3 } from './surfaces';

export const SWEEP_ORIENTATION_MODES = ['perpendicular', 'parallel', 'fixed-twist'] as const;
export type SweepOrientationMode = (typeof SWEEP_ORIENTATION_MODES)[number];

export interface SweepScaleStop {
  /** Normalised arc-length position, 0..1 (clamped). */
  t: number;
  scale: number;
}

export interface OrientedSweepInput {
  profile: Vec3[];
  path: Vec3[];
  orientation?: SweepOrientationMode | undefined;
  /** Total twist in degrees (fixed angle in `fixed-twist` mode). */
  twistDeg?: number | undefined;
  scaleStart?: number | undefined;
  scaleEnd?: number | undefined;
  scaleStops?: readonly SweepScaleStop[] | undefined;
  origin?: Vec3 | undefined;
}

export interface SweepStation {
  /** Normalised arc-length position, 0..1. */
  t: number;
  point: Vec3;
  tangent: Vec3;
  /** Parallel-transport frame normal (world-fixed in parallel mode). */
  normal: Vec3;
  binormal: Vec3;
  twistDeg: number;
  scale: number;
}

export interface OrientedSweep {
  orientation: SweepOrientationMode;
  stations: SweepStation[];
  sections: Vec3[][];
  warnings: string[];
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (v: Vec3, s: number): Vec3 => [v[0] * s, v[1] * s, v[2] * s];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const length = (v: Vec3) => Math.hypot(v[0], v[1], v[2]);
const unit = (v: Vec3, fallback: Vec3): Vec3 => {
  const len = length(v);
  return len > 1e-12 ? mul(v, 1 / len) : fallback;
};
const finite = (value: number | undefined, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/** Rodrigues rotation of `v` about unit `axis` by `angleRad`. */
function rotateAbout(v: Vec3, axis: Vec3, angleRad: number): Vec3 {
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  return add(add(mul(v, cos), mul(cross(axis, v), sin)), mul(axis, dot(axis, v) * (1 - cos)));
}

/** Any unit vector perpendicular to unit `tangent` (least-aligned axis). */
function arbitraryNormal(tangent: Vec3): Vec3 {
  const axes: Vec3[] = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  let best = axes[0] as Vec3;
  for (const axis of axes) {
    if (Math.abs(dot(axis, tangent)) < Math.abs(dot(best, tangent))) best = axis;
  }
  return unit(sub(best, mul(tangent, dot(best, tangent))), [0, 1, 0]);
}

/**
 * Parallel-transport `normal` from `fromTangent` to `toTangent`:
 * rotate by the smallest rotation taking one tangent to the other,
 * then re-orthogonalise. A hairpin (opposite tangents) rotates about
 * any axis perpendicular to the tangent.
 */
function transportNormal(normal: Vec3, fromTangent: Vec3, toTangent: Vec3): Vec3 {
  const axis = cross(fromTangent, toTangent);
  const axisLen = length(axis);
  let moved: Vec3;
  if (axisLen > 1e-12) {
    const angle = Math.atan2(axisLen, dot(fromTangent, toTangent));
    moved = rotateAbout(normal, mul(axis, 1 / axisLen), angle);
  } else if (dot(fromTangent, toTangent) < 0) {
    moved = rotateAbout(normal, arbitraryNormal(fromTangent), Math.PI);
  } else {
    moved = normal;
  }
  return unit(sub(moved, mul(toTangent, dot(moved, toTangent))), arbitraryNormal(toTangent));
}

/** Station tangents: segment direction at ends, mitered inside. */
function stationTangents(path: Vec3[]): Vec3[] {
  const segments = path.slice(1).map((point, i) => unit(sub(point, path[i] as Vec3), [1, 0, 0]));
  return path.map((_, i) => {
    if (i === 0) return segments[0] as Vec3;
    if (i === path.length - 1) return segments[segments.length - 1] as Vec3;
    const incoming = segments[i - 1] as Vec3;
    return unit(add(incoming, segments[i] as Vec3), incoming);
  });
}

function scaleAt(stops: SweepScaleStop[], t: number): number {
  const first = stops[0] as SweepScaleStop;
  const last = stops[stops.length - 1] as SweepScaleStop;
  if (t <= first.t) return first.scale;
  if (t >= last.t) return last.scale;
  for (let i = 1; i < stops.length; i++) {
    const to = stops[i] as SweepScaleStop;
    if (t <= to.t) {
      const from = stops[i - 1] as SweepScaleStop;
      const span = to.t - from.t;
      const f = span > 1e-12 ? (t - from.t) / span : 0;
      return from.scale + (to.scale - from.scale) * f;
    }
  }
  return last.scale;
}

export function orientedSweepSections(input: OrientedSweepInput): OrientedSweep {
  const warnings: string[] = [];
  const orientation: SweepOrientationMode = SWEEP_ORIENTATION_MODES.includes(
    input.orientation as SweepOrientationMode,
  )
    ? (input.orientation as SweepOrientationMode)
    : 'perpendicular';
  const profile = cleanPolyline(input.profile);
  const path = cleanPolyline(input.path);
  if (profile.length < 2) warnings.push('sweep needs a profile of at least two points');
  if (path.length < 2) warnings.push('sweep needs a path of at least two points');
  if (warnings.length > 0) return { orientation, stations: [], sections: [], warnings };

  const clampScale = (value: number, label: string): number => {
    if (!(value > 0)) {
      warnings.push(`${label} scale ${value} is not positive; clamped`);
      return 1e-6;
    }
    return value;
  };
  const stops: SweepScaleStop[] = (
    input.scaleStops && input.scaleStops.length > 0
      ? input.scaleStops.map((stop) => ({
          t: Math.min(1, Math.max(0, finite(stop.t, 0))),
          scale: clampScale(finite(stop.scale, 1), 'stop'),
        }))
      : [
          { t: 0, scale: clampScale(finite(input.scaleStart, 1), 'start') },
          { t: 1, scale: clampScale(finite(input.scaleEnd, 1), 'end') },
        ]
  ).sort((a, b) => a.t - b.t);

  const twistTotal = finite(input.twistDeg, 0);
  const origin = input.origin ?? (profile[0] as Vec3);
  const offsets = profile.map((point) => sub(point, origin));
  const tangents = stationTangents(path);

  // Arc-length parameter per station (twist/scale follow length, not index).
  const cumulative = [0];
  for (let i = 1; i < path.length; i++) {
    cumulative.push(
      (cumulative[i - 1] as number) + length(sub(path[i] as Vec3, path[i - 1] as Vec3)),
    );
  }
  const totalLength = cumulative[cumulative.length - 1] as number;

  // Initial frame and profile offsets decomposed into it.
  const tangent0 = tangents[0] as Vec3;
  const normal0 = arbitraryNormal(tangent0);
  const binormal0 = cross(tangent0, normal0);
  const components = offsets.map(
    (offset) => [dot(offset, normal0), dot(offset, binormal0), dot(offset, tangent0)] as Vec3,
  );

  const stations: SweepStation[] = [];
  const sections: Vec3[][] = [];
  let normal = normal0;
  for (let i = 0; i < path.length; i++) {
    const point = path[i] as Vec3;
    const tangent = tangents[i] as Vec3;
    if (i > 0) normal = transportNormal(normal, tangents[i - 1] as Vec3, tangent);
    const binormal = cross(tangent, normal);
    const t = totalLength > 1e-12 ? (cumulative[i] as number) / totalLength : 0;
    const twistDeg = orientation === 'fixed-twist' ? twistTotal : twistTotal * t;
    const scale = scaleAt(stops, t);
    stations.push({ t, point, tangent, normal, binormal, twistDeg, scale });
    const twistRad = (twistDeg * Math.PI) / 180;
    sections.push(
      offsets.map((offset, j) => {
        const base =
          orientation === 'parallel'
            ? offset
            : add(
                add(
                  mul(normal, (components[j] as Vec3)[0]),
                  mul(binormal, (components[j] as Vec3)[1]),
                ),
                mul(tangent, (components[j] as Vec3)[2]),
              );
        const twisted = twistRad === 0 ? base : rotateAbout(base, tangent, twistRad);
        return add(point, mul(twisted, scale));
      }),
    );
  }
  return { orientation, stations, sections, warnings };
}
