/**
 * Project to surface (Fusion parity §3, PLAN row 39,
 * .agents/notes/requirements/fusion360.md "Project to surface (curve
 * projected onto face)"). Pure: given a curve as a polyline of 3D
 * points and an analytic target face (plane, cylinder or sphere),
 * project every point onto the face either to its closest point on
 * the surface or along a fixed vector (ray/surface intersection),
 * reporting the projected point, surface normal, travel distance and
 * the projected polyline length. Slice 26 projected onto the sketch
 * plane only; this is the onto-face engine. Canvas face picking,
 * trimmed-face bounds (projection lands on the underlying analytic
 * surface), torus/freeform faces and wrap projection remain.
 */

export type ProjectVec3 = [number, number, number];

export type ProjectTargetFace =
  | { kind: 'plane'; point: ProjectVec3; normal: ProjectVec3 }
  | {
      kind: 'cylinder';
      axisPoint: ProjectVec3;
      axisDirection: ProjectVec3;
      radiusMm: number;
    }
  | { kind: 'sphere'; center: ProjectVec3; radiusMm: number };

export type ProjectMode =
  | { kind: 'closest' }
  | {
      kind: 'along-vector';
      direction: ProjectVec3;
      /** Which intersection when the ray pierces the face twice. */
      hit?: 'nearest' | 'farthest' | undefined;
    };

export interface ProjectToSurfaceInput {
  points: readonly ProjectVec3[];
  face: ProjectTargetFace;
  mode?: ProjectMode | undefined;
  /** Refuse points whose projection travels further than this. */
  maxDistanceMm?: number | undefined;
  /** Treat the polyline as a closed loop for length purposes. */
  closed?: boolean | undefined;
}

export type ProjectRefusalCode =
  | 'empty-curve'
  | 'non-finite-point'
  | 'degenerate-face'
  | 'degenerate-direction'
  | 'point-on-cylinder-axis'
  | 'point-at-sphere-centre'
  | 'ray-parallel-to-plane'
  | 'ray-parallel-to-cylinder-axis'
  | 'ray-misses-face'
  | 'intersection-behind-curve'
  | 'beyond-max-distance';

export interface ProjectedPoint {
  index: number;
  source: ProjectVec3;
  projected: ProjectVec3 | null;
  /** Outward unit surface normal at the projected point. */
  normal: ProjectVec3 | null;
  /** Distance travelled from source to projected point, mm. */
  distanceMm: number | null;
  refusal: { code: ProjectRefusalCode; message: string } | null;
}

export interface ProjectToSurfaceResult {
  /** True when every point projected. */
  ok: boolean;
  faceKind: ProjectTargetFace['kind'];
  mode: ProjectMode['kind'];
  points: ProjectedPoint[];
  /** Successful projections in curve order. */
  projectedPoints: ProjectVec3[];
  /** Length of the projected polyline over consecutive successes. */
  projectedLengthMm: number;
  /** Largest travel distance among successful points, mm. */
  maxDistanceMm: number;
  refusals: Array<{ index: number; code: ProjectRefusalCode; message: string }>;
}

const EPS = 1e-9;

const sub = (a: ProjectVec3, b: ProjectVec3): ProjectVec3 => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];
const add = (a: ProjectVec3, b: ProjectVec3): ProjectVec3 => [
  a[0] + b[0],
  a[1] + b[1],
  a[2] + b[2],
];
const scale = (a: ProjectVec3, s: number): ProjectVec3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: ProjectVec3, b: ProjectVec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: ProjectVec3) => Math.hypot(a[0], a[1], a[2]);
const isFiniteVec = (a: ProjectVec3) => a.every((v) => Number.isFinite(v));

function unit(a: ProjectVec3): ProjectVec3 | null {
  if (!isFiniteVec(a)) return null;
  const length = len(a);
  if (length <= EPS) return null;
  return scale(a, 1 / length);
}

/** Component of `a` perpendicular to unit vector `axis`. */
const perpendicular = (a: ProjectVec3, axis: ProjectVec3): ProjectVec3 =>
  sub(a, scale(axis, dot(a, axis)));

type Hit = { projected: ProjectVec3; normal: ProjectVec3 };
type Miss = { code: ProjectRefusalCode; message: string };

function closestOnFace(face: ProjectTargetFace, p: ProjectVec3): Hit | Miss {
  switch (face.kind) {
    case 'plane': {
      const normal = unit(face.normal);
      if (!normal || !isFiniteVec(face.point))
        return { code: 'degenerate-face', message: 'plane normal is zero or non-finite' };
      const signed = dot(sub(p, face.point), normal);
      return { projected: sub(p, scale(normal, signed)), normal };
    }
    case 'cylinder': {
      const axis = unit(face.axisDirection);
      if (!axis || !isFiniteVec(face.axisPoint) || !(face.radiusMm > 0))
        return {
          code: 'degenerate-face',
          message: 'cylinder axis is zero/non-finite or radius is not positive',
        };
      const radial = perpendicular(sub(p, face.axisPoint), axis);
      const radialLen = len(radial);
      if (radialLen <= EPS)
        return {
          code: 'point-on-cylinder-axis',
          message: 'closest point is undefined for a point on the cylinder axis',
        };
      const normal = scale(radial, 1 / radialLen);
      const axial = add(face.axisPoint, scale(axis, dot(sub(p, face.axisPoint), axis)));
      return { projected: add(axial, scale(normal, face.radiusMm)), normal };
    }
    case 'sphere': {
      if (!isFiniteVec(face.center) || !(face.radiusMm > 0))
        return {
          code: 'degenerate-face',
          message: 'sphere centre non-finite or radius not positive',
        };
      const radial = sub(p, face.center);
      const radialLen = len(radial);
      if (radialLen <= EPS)
        return {
          code: 'point-at-sphere-centre',
          message: 'closest point is undefined for a point at the sphere centre',
        };
      const normal = scale(radial, 1 / radialLen);
      return { projected: add(face.center, scale(normal, face.radiusMm)), normal };
    }
  }
}

function pickRoot(roots: number[], hit: 'nearest' | 'farthest'): number | Miss {
  const forward = roots.filter((t) => t >= -EPS).map((t) => Math.max(0, t));
  if (forward.length === 0)
    return {
      code: 'intersection-behind-curve',
      message: 'the face intersection lies behind the curve point along the vector',
    };
  return hit === 'farthest' ? Math.max(...forward) : Math.min(...forward);
}

function alongVectorOnFace(
  face: ProjectTargetFace,
  p: ProjectVec3,
  direction: ProjectVec3,
  hit: 'nearest' | 'farthest',
): Hit | Miss {
  switch (face.kind) {
    case 'plane': {
      const normal = unit(face.normal);
      if (!normal || !isFiniteVec(face.point))
        return { code: 'degenerate-face', message: 'plane normal is zero or non-finite' };
      const denom = dot(direction, normal);
      if (Math.abs(denom) <= EPS)
        return {
          code: 'ray-parallel-to-plane',
          message: 'projection vector is parallel to the target plane',
        };
      const t = dot(sub(face.point, p), normal) / denom;
      if (t < -EPS)
        return {
          code: 'intersection-behind-curve',
          message: 'the plane intersection lies behind the curve point along the vector',
        };
      return { projected: add(p, scale(direction, Math.max(0, t))), normal };
    }
    case 'sphere': {
      if (!isFiniteVec(face.center) || !(face.radiusMm > 0))
        return {
          code: 'degenerate-face',
          message: 'sphere centre non-finite or radius not positive',
        };
      const rel = sub(p, face.center);
      const b = dot(rel, direction);
      const c = dot(rel, rel) - face.radiusMm * face.radiusMm;
      const disc = b * b - c;
      if (disc < -EPS)
        return { code: 'ray-misses-face', message: 'projection ray misses the sphere' };
      const root = Math.sqrt(Math.max(0, disc));
      const t = pickRoot([-b - root, -b + root], hit);
      if (typeof t !== 'number') return t;
      const projected = add(p, scale(direction, t));
      const normal = unit(sub(projected, face.center));
      if (!normal) return { code: 'degenerate-face', message: 'sphere normal is undefined' };
      return { projected, normal };
    }
    case 'cylinder': {
      const axis = unit(face.axisDirection);
      if (!axis || !isFiniteVec(face.axisPoint) || !(face.radiusMm > 0))
        return {
          code: 'degenerate-face',
          message: 'cylinder axis is zero/non-finite or radius is not positive',
        };
      const rel = perpendicular(sub(p, face.axisPoint), axis);
      const dirPerp = perpendicular(direction, axis);
      const a = dot(dirPerp, dirPerp);
      if (a <= EPS)
        return {
          code: 'ray-parallel-to-cylinder-axis',
          message: 'projection vector is parallel to the cylinder axis',
        };
      const b = 2 * dot(rel, dirPerp);
      const c = dot(rel, rel) - face.radiusMm * face.radiusMm;
      const disc = b * b - 4 * a * c;
      if (disc < -EPS)
        return { code: 'ray-misses-face', message: 'projection ray misses the cylinder' };
      const root = Math.sqrt(Math.max(0, disc));
      const t = pickRoot([(-b - root) / (2 * a), (-b + root) / (2 * a)], hit);
      if (typeof t !== 'number') return t;
      const projected = add(p, scale(direction, t));
      const radial = perpendicular(sub(projected, face.axisPoint), axis);
      const normal = unit(radial);
      if (!normal) return { code: 'degenerate-face', message: 'cylinder normal is undefined' };
      return { projected, normal };
    }
  }
}

export function projectToSurfaceCatalogue() {
  return {
    faces: ['plane', 'cylinder', 'sphere'] as const,
    modes: ['closest', 'along-vector'] as const,
    hitSelections: ['nearest', 'farthest'] as const,
    unsupported: [
      'torus face',
      'freeform/B-spline face',
      'trimmed-face bounds check',
      'wrap projection',
      'canvas face picking',
    ] as const,
  };
}

/**
 * Project every curve point onto the target face. Fail-closed per
 * point: a refused point carries a named refusal and no projected
 * geometry, the rest of the curve still projects, and `ok` is true
 * only when every point landed.
 */
export function projectToSurface(input: ProjectToSurfaceInput): ProjectToSurfaceResult {
  const mode: ProjectMode = input.mode ?? { kind: 'closest' };
  const direction = mode.kind === 'along-vector' ? unit(mode.direction) : null;
  const maxDistance =
    input.maxDistanceMm !== undefined && Number.isFinite(input.maxDistanceMm)
      ? input.maxDistanceMm
      : null;

  const points: ProjectedPoint[] = input.points.map((source, index) => {
    const refuse = (code: ProjectRefusalCode, message: string): ProjectedPoint => ({
      index,
      source,
      projected: null,
      normal: null,
      distanceMm: null,
      refusal: { code, message },
    });
    if (!isFiniteVec(source))
      return refuse('non-finite-point', `curve point ${index} is not finite`);
    if (mode.kind === 'along-vector' && !direction)
      return refuse('degenerate-direction', 'projection vector is zero or non-finite');
    const hit =
      mode.kind === 'closest'
        ? closestOnFace(input.face, source)
        : alongVectorOnFace(input.face, source, direction as ProjectVec3, mode.hit ?? 'nearest');
    if (!('projected' in hit)) return refuse(hit.code, hit.message);
    const distanceMm = len(sub(hit.projected, source));
    if (maxDistance !== null && distanceMm > maxDistance + EPS)
      return refuse(
        'beyond-max-distance',
        `projection travels ${distanceMm} mm, beyond the ${maxDistance} mm limit`,
      );
    return {
      index,
      source,
      projected: hit.projected,
      normal: hit.normal,
      distanceMm,
      refusal: null,
    };
  });

  if (input.points.length === 0) {
    points.push({
      index: 0,
      source: [0, 0, 0],
      projected: null,
      normal: null,
      distanceMm: null,
      refusal: { code: 'empty-curve', message: 'curve has no points to project' },
    });
  }

  const projectedPoints = points.flatMap((point) => (point.projected ? [point.projected] : []));
  let projectedLengthMm = 0;
  const segmentCount = input.closed ? points.length : points.length - 1;
  for (let i = 0; i < segmentCount; i += 1) {
    const a = points[i]?.projected;
    const b = points[(i + 1) % points.length]?.projected;
    if (a && b) projectedLengthMm += len(sub(b, a));
  }

  return {
    ok: points.every((point) => point.refusal === null),
    faceKind: input.face.kind,
    mode: mode.kind,
    points,
    projectedPoints,
    projectedLengthMm,
    maxDistanceMm: Math.max(0, ...points.map((point) => point.distanceMm ?? 0)),
    refusals: points.flatMap((point) =>
      point.refusal ? [{ index: point.index, ...point.refusal }] : [],
    ),
  };
}
