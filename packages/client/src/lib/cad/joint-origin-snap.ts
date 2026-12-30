/**
 * Joint origin snap resolution (Fusion parity §8,
 * .agents/notes/requirements/fusion360.md "Joint origin placement:
 * snap to face centre, edge midpoint, vertex, hole axis"). Pure: given
 * the pick point and the candidate geometry under it, resolve where a
 * joint origin snaps and which axis it takes, so a viewport pick, a
 * typed request and an agent call (cad.jointOrigin.snap, auto-MCP)
 * land on the same numbers. Units mm.
 *
 * Snap points: a planar face snaps to its area centroid (shoelace
 * centroid on the dominant projection plane, lifted back onto the
 * face plane — exact for concave loops, not just the corner average)
 * with the face normal as axis; an edge to its midpoint with the edge
 * direction as axis; a vertex to itself with no axis; a hole to the
 * closest point on its axis line (clamped to the hole depth range
 * when given) with the hole axis. Candidates within the snap
 * tolerance rank nearest first; exact ties break toward the more
 * specific geometry (vertex, then hole, then edge, then face), then
 * by id, so ranking is deterministic. Degenerate candidates (zero
 * edge, zero-area or non-planar face, zero hole axis, non-finite
 * coordinates, duplicate id) are refused by name in `refused`, never
 * silently dropped or approximated. Viewport snap picking remains
 * panel work; this is the resolution it will call.
 */

export type JointOriginVec3 = [number, number, number];

export type JointOriginSnapKind = 'face' | 'edge' | 'vertex' | 'hole';

export type JointOriginSnapCandidate =
  | {
      id: string;
      kind: 'face';
      /** Ordered boundary loop of the planar face, first point not repeated. */
      corners: JointOriginVec3[];
    }
  | { id: string; kind: 'edge'; from: JointOriginVec3; to: JointOriginVec3 }
  | { id: string; kind: 'vertex'; point: JointOriginVec3 }
  | {
      id: string;
      kind: 'hole';
      /** A point on the hole axis (the hole centre at its face). */
      center: JointOriginVec3;
      /** Hole axis direction; need not be unit length. */
      axis: JointOriginVec3;
      /** Optional [min, max] travel along the axis from `center`, mm. */
      depthRange?: [number, number] | undefined;
    };

export interface JointOriginSnapInput {
  /** Pick point in model space, mm. */
  cursor: JointOriginVec3;
  candidates: JointOriginSnapCandidate[];
  /** Snap capture radius, mm. Default 5. */
  snapTolerance?: number | undefined;
  /** Restrict to these kinds; omitted means all four. */
  enabledKinds?: JointOriginSnapKind[] | undefined;
  /**
   * A face whose corners deviate from its best-fit plane by more than
   * this (mm) is refused as non-planar. Default 0.1.
   */
  planarityTolerance?: number | undefined;
}

export interface JointOriginSnap {
  id: string;
  kind: JointOriginSnapKind;
  /** Resolved joint origin, mm. */
  point: JointOriginVec3;
  /** Unit joint axis; null for a vertex, which carries no direction. */
  axis: JointOriginVec3 | null;
  /** Cursor-to-snap-point distance, mm. */
  distance: number;
}

export interface JointOriginSnapRefusal {
  id: string;
  kind: JointOriginSnapKind;
  reason: string;
}

export interface JointOriginSnapResult {
  /** False only for invalid input as a whole (see `reason`). */
  ok: boolean;
  reason: string | null;
  /** Winning snap, or null when nothing is within tolerance. */
  best: JointOriginSnap | null;
  /** Every snap within tolerance, ranked nearest first. */
  candidates: JointOriginSnap[];
  /** Degenerate candidates, refused by name. */
  refused: JointOriginSnapRefusal[];
}

const MAX_CANDIDATES = 10000;
const KIND_PRIORITY: Record<JointOriginSnapKind, number> = {
  vertex: 0,
  hole: 1,
  edge: 2,
  face: 3,
};

const round6 = (value: number) => Math.round(value * 1e6) / 1e6;
const roundVec = (v: JointOriginVec3): JointOriginVec3 => [
  round6(v[0]),
  round6(v[1]),
  round6(v[2]),
];
const isFiniteVec = (v: JointOriginVec3) => v.every((n) => Number.isFinite(n));
const sub = (a: JointOriginVec3, b: JointOriginVec3): JointOriginVec3 => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];
const add = (a: JointOriginVec3, b: JointOriginVec3): JointOriginVec3 => [
  a[0] + b[0],
  a[1] + b[1],
  a[2] + b[2],
];
const scale = (a: JointOriginVec3, k: number): JointOriginVec3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: JointOriginVec3, b: JointOriginVec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: JointOriginVec3, b: JointOriginVec3): JointOriginVec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const len = (a: JointOriginVec3) => Math.hypot(a[0], a[1], a[2]);

type Resolved = { point: JointOriginVec3; axis: JointOriginVec3 | null } | { reason: string };

function resolveFace(corners: JointOriginVec3[], planarityTolerance: number): Resolved {
  if (corners.length < 3) return { reason: 'face-needs-three-corners' };
  if (!corners.every(isFiniteVec)) return { reason: 'non-finite-coordinates' };
  // Newell normal: direction by winding, magnitude twice the area.
  let normal: JointOriginVec3 = [0, 0, 0];
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i] as JointOriginVec3;
    const b = corners[(i + 1) % corners.length] as JointOriginVec3;
    normal = add(normal, cross(a, b));
  }
  const normalLen = len(normal);
  if (normalLen === 0) return { reason: 'face-zero-area' };
  const unitNormal = scale(normal, 1 / normalLen);
  const origin = corners[0] as JointOriginVec3;
  const deviation = Math.max(
    ...corners.map((corner) => Math.abs(dot(unitNormal, sub(corner, origin)))),
  );
  if (deviation > planarityTolerance) return { reason: 'face-not-planar' };

  // Shoelace centroid on the dominant projection plane (the two axes
  // the normal points least along), then lift the dropped coordinate
  // back through the face plane equation.
  const dropped = unitNormal.indexOf(
    unitNormal.reduce((best, n) => (Math.abs(n) > Math.abs(best) ? n : best), 0),
  );
  const [u, v] = [0, 1, 2].filter((axis) => axis !== dropped) as [number, number];
  let twiceArea = 0;
  let cu = 0;
  let cv = 0;
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i] as JointOriginVec3;
    const b = corners[(i + 1) % corners.length] as JointOriginVec3;
    const w = (a[u] as number) * (b[v] as number) - (b[u] as number) * (a[v] as number);
    twiceArea += w;
    cu += ((a[u] as number) + (b[u] as number)) * w;
    cv += ((a[v] as number) + (b[v] as number)) * w;
  }
  if (twiceArea === 0) return { reason: 'face-zero-area' };
  const point: JointOriginVec3 = [0, 0, 0];
  point[u] = cu / (3 * twiceArea);
  point[v] = cv / (3 * twiceArea);
  point[dropped] =
    (dot(unitNormal, origin) -
      (unitNormal[u] as number) * (point[u] as number) -
      (unitNormal[v] as number) * (point[v] as number)) /
    (unitNormal[dropped] as number);
  return { point, axis: unitNormal };
}

function resolveCandidate(
  candidate: JointOriginSnapCandidate,
  cursor: JointOriginVec3,
  planarityTolerance: number,
): Resolved {
  switch (candidate.kind) {
    case 'face':
      return resolveFace(candidate.corners, planarityTolerance);
    case 'edge': {
      if (!isFiniteVec(candidate.from) || !isFiniteVec(candidate.to))
        return { reason: 'non-finite-coordinates' };
      const direction = sub(candidate.to, candidate.from);
      const length = len(direction);
      if (length === 0) return { reason: 'edge-zero-length' };
      return {
        point: scale(add(candidate.from, candidate.to), 0.5),
        axis: scale(direction, 1 / length),
      };
    }
    case 'vertex': {
      if (!isFiniteVec(candidate.point)) return { reason: 'non-finite-coordinates' };
      return { point: candidate.point, axis: null };
    }
    case 'hole': {
      if (!isFiniteVec(candidate.center) || !isFiniteVec(candidate.axis))
        return { reason: 'non-finite-coordinates' };
      const axisLen = len(candidate.axis);
      if (axisLen === 0) return { reason: 'hole-zero-axis' };
      const axis = scale(candidate.axis, 1 / axisLen);
      let travel = dot(sub(cursor, candidate.center), axis);
      if (candidate.depthRange !== undefined) {
        const [min, max] = candidate.depthRange;
        if (!Number.isFinite(min) || !Number.isFinite(max) || min > max)
          return { reason: 'hole-depth-range-invalid' };
        travel = Math.min(max, Math.max(min, travel));
      }
      return { point: add(candidate.center, scale(axis, travel)), axis };
    }
  }
}

export function jointOriginSnap(input: JointOriginSnapInput): JointOriginSnapResult {
  const refused: JointOriginSnapRefusal[] = [];
  const fail = (reason: string): JointOriginSnapResult => ({
    ok: false,
    reason,
    best: null,
    candidates: [],
    refused,
  });
  if (!isFiniteVec(input.cursor)) return fail('cursor-non-finite');
  const tolerance = input.snapTolerance ?? 5;
  if (!Number.isFinite(tolerance) || tolerance <= 0) return fail('snap-tolerance-invalid');
  const planarityTolerance = input.planarityTolerance ?? 0.1;
  if (!Number.isFinite(planarityTolerance) || planarityTolerance < 0)
    return fail('planarity-tolerance-invalid');
  if (input.candidates.length > MAX_CANDIDATES) return fail('too-many-candidates');

  const enabled = input.enabledKinds ? new Set(input.enabledKinds) : null;
  const seen = new Set<string>();
  const snaps: JointOriginSnap[] = [];
  for (const candidate of input.candidates) {
    if (enabled && !enabled.has(candidate.kind)) continue;
    if (seen.has(candidate.id)) {
      refused.push({ id: candidate.id, kind: candidate.kind, reason: 'duplicate-id' });
      continue;
    }
    seen.add(candidate.id);
    const resolved = resolveCandidate(candidate, input.cursor, planarityTolerance);
    if ('reason' in resolved) {
      refused.push({ id: candidate.id, kind: candidate.kind, reason: resolved.reason });
      continue;
    }
    const distance = len(sub(input.cursor, resolved.point));
    if (distance > tolerance) continue;
    snaps.push({
      id: candidate.id,
      kind: candidate.kind,
      point: roundVec(resolved.point),
      axis: resolved.axis === null ? null : roundVec(resolved.axis),
      distance: round6(distance),
    });
  }

  snaps.sort((a, b) => {
    if (Math.abs(a.distance - b.distance) > 1e-9) return a.distance - b.distance;
    const byKind = KIND_PRIORITY[a.kind] - KIND_PRIORITY[b.kind];
    if (byKind !== 0) return byKind;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  return { ok: true, reason: null, best: snaps[0] ?? null, candidates: snaps, refused };
}
