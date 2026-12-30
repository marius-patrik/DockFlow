/**
 * Revolve extent resolution (Fusion parity §4, PLAN 35-36,
 * .agents/notes/requirements/fusion360.md "Revolve: angle, full,
 * symmetric (done, slice 4), to-object extents"). Pure: given the
 * sketch profile in axis-local coordinates (radius from the revolve
 * axis, axial position along it; the profile starts in the sketch
 * plane at angle 0) resolve the signed angular sweep for angle /
 * full / to-object extents with one-side, two-sides and symmetric
 * direction. A to-object target is an angular sector around the same
 * axis with radial/axial bounds (a face or body reduced to the sector
 * it occupies); contact is the first angle at which the swept profile
 * reaches a target whose radial/axial rectangle actually overlaps the
 * profile polygon, not merely its bounding box. A sector whose start
 * and end angles are equal is a plane through the axis (to-face).
 * Kernel wiring of the resolved extent into the revolve feature and
 * viewport target picking remain.
 */

export type RevolveExtentMode = 'angle' | 'full' | 'to-object';
export type RevolveDirection = 'one-side' | 'two-sides' | 'symmetric';
export type RevolveExtentStatus = 'resolved' | 'no-contact' | 'already-intersecting' | 'invalid';

export interface RevolveProfilePoint {
  /** Distance from the revolve axis; must be >= 0 (touching is fine). */
  radius: number;
  /** Position along the revolve axis. */
  axial: number;
}

export interface RevolveTargetSector {
  id: string;
  /** Sector spans counter-clockwise from start to end, wrapping past
   * 360; equal start/end is a plane through the axis. */
  startAngleDeg: number;
  endAngleDeg: number;
  minRadius: number;
  maxRadius: number;
  minAxial: number;
  maxAxial: number;
}

export interface RevolveExtentInput {
  /** Closed profile polygon (last point need not repeat the first). */
  profile: readonly RevolveProfilePoint[];
  mode: RevolveExtentMode;
  /** Angle mode: sweep magnitude, degrees in (0, 360]. */
  angleDeg?: number | undefined;
  /** Two-sides direction: sweep magnitude on the opposite side. */
  angle2Deg?: number | undefined;
  direction?: RevolveDirection | undefined;
  /** Sweep in the negative angular direction. */
  flip?: boolean | undefined;
  /** To-object mode: candidate target sectors. */
  targets?: readonly RevolveTargetSector[] | undefined;
  /** To-object mode: degrees past first contact (negative stops short). */
  offsetDeg?: number | undefined;
  /** To-object mode: search cap, degrees in (0, 360]. Default 360. */
  maxAngleDeg?: number | undefined;
}

export interface RevolveExtentResult {
  status: RevolveExtentStatus;
  mode: RevolveExtentMode;
  /** Signed sweep interval, sweepFromDeg <= sweepToDeg, degrees. */
  sweepFromDeg: number;
  sweepToDeg: number;
  /** Total swept magnitude (sweepToDeg - sweepFromDeg). */
  extentDeg: number;
  /** Target first contacted in to-object mode, else null. */
  contactTargetId: string | null;
  /** Signed angle of first contact in to-object mode, else null. */
  contactAngleDeg: number | null;
  /** Why the extent did not resolve, else null. */
  reason: string | null;
}

const EPS = 1e-9;
const round6 = (value: number) => Math.round(value * 1e6) / 1e6;
const finite = (value: number) => Number.isFinite(value);
/** Angle normalized to [0, 360). */
const norm360 = (deg: number) => ((deg % 360) + 360) % 360;

function result(
  input: RevolveExtentInput,
  status: RevolveExtentStatus,
  from: number,
  to: number,
  contactTargetId: string | null = null,
  contactAngleDeg: number | null = null,
  reason: string | null = null,
): RevolveExtentResult {
  const sweepFromDeg = round6(Math.min(from, to));
  const sweepToDeg = round6(Math.max(from, to));
  return {
    status,
    mode: input.mode,
    sweepFromDeg,
    sweepToDeg,
    extentDeg: round6(sweepToDeg - sweepFromDeg),
    contactTargetId,
    contactAngleDeg: contactAngleDeg === null ? null : round6(contactAngleDeg),
    reason,
  };
}

const invalid = (input: RevolveExtentInput, reason: string) =>
  result(input, 'invalid', 0, 0, null, null, reason);

/** Point in polygon (radius/axial plane), boundary counts as inside. */
function pointInProfile(
  profile: readonly RevolveProfilePoint[],
  radius: number,
  axial: number,
): boolean {
  let inside = false;
  for (let i = 0, j = profile.length - 1; i < profile.length; j = i++) {
    const a = profile[i] as RevolveProfilePoint;
    const b = profile[j] as RevolveProfilePoint;
    // On-segment check so a rectangle corner on the profile edge counts.
    const cross =
      (radius - a.radius) * (b.axial - a.axial) - (axial - a.axial) * (b.radius - a.radius);
    if (
      Math.abs(cross) <= EPS &&
      radius >= Math.min(a.radius, b.radius) - EPS &&
      radius <= Math.max(a.radius, b.radius) + EPS &&
      axial >= Math.min(a.axial, b.axial) - EPS &&
      axial <= Math.max(a.axial, b.axial) + EPS
    ) {
      return true;
    }
    if (
      a.axial > axial !== b.axial > axial &&
      radius < ((b.radius - a.radius) * (axial - a.axial)) / (b.axial - a.axial) + a.radius
    ) {
      inside = !inside;
    }
  }
  return inside;
}

/** Segment vs axis-aligned rectangle via Liang-Barsky clipping. */
function segmentHitsRect(
  a: RevolveProfilePoint,
  b: RevolveProfilePoint,
  target: RevolveTargetSector,
): boolean {
  let t0 = 0;
  let t1 = 1;
  const dr = b.radius - a.radius;
  const da = b.axial - a.axial;
  const edges: Array<[number, number]> = [
    [-dr, a.radius - target.minRadius],
    [dr, target.maxRadius - a.radius],
    [-da, a.axial - target.minAxial],
    [da, target.maxAxial - a.axial],
  ];
  for (const [p, q] of edges) {
    if (Math.abs(p) <= EPS) {
      if (q < -EPS) return false;
    } else {
      const t = q / p;
      if (p < 0) t0 = Math.max(t0, t);
      else t1 = Math.min(t1, t);
      if (t0 > t1 + EPS) return false;
    }
  }
  return true;
}

/** True when the target's radial/axial rectangle overlaps the profile
 * polygon itself, so a target sitting in a profile notch is no contact. */
function profileOverlapsTarget(
  profile: readonly RevolveProfilePoint[],
  target: RevolveTargetSector,
): boolean {
  for (const point of profile) {
    if (
      point.radius >= target.minRadius - EPS &&
      point.radius <= target.maxRadius + EPS &&
      point.axial >= target.minAxial - EPS &&
      point.axial <= target.maxAxial + EPS
    ) {
      return true;
    }
  }
  for (let i = 0, j = profile.length - 1; i < profile.length; j = i++) {
    if (
      segmentHitsRect(profile[j] as RevolveProfilePoint, profile[i] as RevolveProfilePoint, target)
    ) {
      return true;
    }
  }
  return pointInProfile(profile, target.minRadius, target.minAxial);
}

/**
 * Angular distance from angle 0, searching in `sign` direction, to
 * first entry into the sector; 0 when the profile plane already lies
 * inside the sector, null only for a degenerate sector (never here:
 * a plane sector is always reached within one turn).
 */
function entryDistanceDeg(target: RevolveTargetSector, sign: 1 | -1): number {
  const width = norm360(target.endAngleDeg - target.startAngleDeg);
  // Mirror the sector when searching negative so entry is always the
  // counter-clockwise start in search coordinates.
  const start = sign === 1 ? norm360(target.startAngleDeg) : norm360(-target.endAngleDeg);
  if (width === 0) return start; // plane through the axis
  // Angle 0 inside the sector (start behind us, end ahead) means the
  // starting profile already intersects the target.
  const travelledIntoSector = norm360(-start);
  if (travelledIntoSector < width - EPS || start <= EPS) return 0;
  return start;
}

function validateProfile(input: RevolveExtentInput): string | null {
  if (input.profile.length < 3) return 'profile needs at least 3 points';
  for (const point of input.profile) {
    if (!finite(point.radius) || !finite(point.axial)) {
      return 'profile points must be finite';
    }
    if (point.radius < -EPS) {
      return 'profile crosses the revolve axis (negative radius)';
    }
  }
  if (!input.profile.some((point) => point.radius > EPS)) {
    return 'profile lies entirely on the revolve axis';
  }
  return null;
}

function resolveAngleExtent(
  input: RevolveExtentInput,
  direction: RevolveDirection,
  sign: number,
): RevolveExtentResult {
  const angle = input.angleDeg;
  if (angle === undefined || !finite(angle) || angle <= 0 || angle > 360) {
    return invalid(input, 'angleDeg must be within (0, 360]');
  }
  if (direction === 'symmetric') {
    return result(input, 'resolved', -angle / 2, angle / 2);
  }
  if (direction === 'two-sides') {
    const angle2 = input.angle2Deg;
    if (angle2 === undefined || !finite(angle2) || angle2 <= 0 || angle + angle2 > 360 + EPS) {
      return invalid(input, 'angle2Deg must be positive with angleDeg + angle2Deg <= 360');
    }
    return sign === 1
      ? result(input, 'resolved', -angle2, angle)
      : result(input, 'resolved', -angle, angle2);
  }
  return sign === 1 ? result(input, 'resolved', 0, angle) : result(input, 'resolved', -angle, 0);
}

function resolveToObjectExtent(
  input: RevolveExtentInput,
  direction: RevolveDirection,
  sign: number,
): RevolveExtentResult {
  if (direction !== 'one-side') {
    return invalid(input, 'to-object extent is one-side only');
  }
  const maxAngle = input.maxAngleDeg ?? 360;
  if (!finite(maxAngle) || maxAngle <= 0 || maxAngle > 360) {
    return invalid(input, 'maxAngleDeg must be within (0, 360]');
  }
  const offset = input.offsetDeg ?? 0;
  if (!finite(offset)) return invalid(input, 'offsetDeg must be finite');
  const targets = input.targets ?? [];
  for (const target of targets) {
    if (
      !finite(target.startAngleDeg) ||
      !finite(target.endAngleDeg) ||
      !finite(target.minRadius) ||
      !finite(target.maxRadius) ||
      !finite(target.minAxial) ||
      !finite(target.maxAxial) ||
      target.minRadius < -EPS ||
      target.minRadius > target.maxRadius ||
      target.minAxial > target.maxAxial
    ) {
      return invalid(input, `target ${target.id} has invalid bounds`);
    }
  }

  let best: { target: RevolveTargetSector; distance: number } | null = null;
  for (const target of targets) {
    if (!profileOverlapsTarget(input.profile, target)) continue;
    const distance = entryDistanceDeg(target, sign as 1 | -1);
    if (distance > maxAngle + EPS) continue;
    if (!best || distance < best.distance - EPS) best = { target, distance };
  }
  if (!best) {
    return result(
      input,
      'no-contact',
      0,
      0,
      null,
      null,
      targets.length === 0
        ? 'no target object given'
        : 'no target overlaps the profile within maxAngleDeg',
    );
  }
  const contactAngle = sign * best.distance;
  if (best.distance <= EPS) {
    return result(
      input,
      'already-intersecting',
      0,
      0,
      best.target.id,
      0,
      'profile already intersects the target at angle 0',
    );
  }
  const extent = Math.min(360, Math.max(0, best.distance + offset));
  return sign === 1
    ? result(input, 'resolved', 0, extent, best.target.id, contactAngle)
    : result(input, 'resolved', -extent, 0, best.target.id, contactAngle);
}

export function resolveRevolveExtent(input: RevolveExtentInput): RevolveExtentResult {
  const profileError = validateProfile(input);
  if (profileError) return invalid(input, profileError);
  if (input.mode === 'full') return result(input, 'resolved', 0, 360);
  const direction = input.direction ?? 'one-side';
  const sign = input.flip ? -1 : 1;
  return input.mode === 'angle'
    ? resolveAngleExtent(input, direction, sign)
    : resolveToObjectExtent(input, direction, sign);
}

export function revolveExtentCatalogue() {
  return {
    modes: ['angle', 'full', 'to-object'] as const,
    directions: ['one-side', 'two-sides', 'symmetric'] as const,
    statuses: ['resolved', 'no-contact', 'already-intersecting', 'invalid'] as const,
    remainder:
      'kernel wiring of the resolved extent into the revolve feature and viewport target picking remain',
  };
}
