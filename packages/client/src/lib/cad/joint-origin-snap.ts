/**
 * Joint-origin placement snap (Fusion parity §8): resolve a picked
 * point against snap candidates harvested from component geometry —
 * face centres, edge midpoints, vertices and hole axes — to the
 * origin (and axis, where the candidate defines one) a new joint
 * starts from. Pure: the viewport supplies candidates from its pick
 * ray; agents supply them through `cad.jointOriginSnap`. Viewport
 * candidate harvesting/rendering is the remaining UI wiring.
 */

export type CadJointSnapKind = 'face-centre' | 'edge-midpoint' | 'vertex' | 'hole-axis';

export interface CadJointSnapCandidate {
  id: string;
  kind: CadJointSnapKind;
  /** Face centre / edge midpoint / vertex point; hole-axis: a point on the axis line. */
  position: [number, number, number];
  /** Face normal, edge direction or hole axis direction; vertices define none. */
  axis?: [number, number, number] | undefined;
}

export interface CadJointOriginSnap {
  candidateId: string;
  kind: CadJointSnapKind;
  origin: [number, number, number];
  /** Normalised candidate axis; null for a vertex (joint keeps its default axis). */
  axis: [number, number, number] | null;
  distanceMm: number;
}

const KIND_PRIORITY: Record<CadJointSnapKind, number> = {
  'hole-axis': 0,
  'face-centre': 1,
  'edge-midpoint': 2,
  vertex: 3,
};

const finite3 = (value: readonly number[]): value is [number, number, number] =>
  value.length === 3 && value.every((entry) => Number.isFinite(entry));

/**
 * Nearest candidate within `toleranceMm` of `point`, or null when
 * none is in range. A hole-axis candidate snaps to the projection of
 * the point onto its axis line, so picking anywhere along a bore
 * lands on the bore centreline at the picked depth; every other kind
 * snaps to its fixed position. Equal distances resolve by kind
 * priority (hole-axis, face-centre, edge-midpoint, vertex), then by
 * candidate id, so the result is independent of candidate order.
 * Junk candidates (non-finite position, a hole axis without a usable
 * direction, unknown kind) are skipped rather than failing the pick.
 */
export function snapJointOrigin(
  point: [number, number, number],
  candidates: readonly CadJointSnapCandidate[],
  toleranceMm: number,
): CadJointOriginSnap | null {
  if (!finite3(point) || !Number.isFinite(toleranceMm) || toleranceMm < 0) return null;
  let best: (CadJointOriginSnap & { priority: number }) | null = null;
  for (const candidate of candidates.slice(0, 10_000)) {
    const priority = KIND_PRIORITY[candidate.kind];
    if (priority === undefined || !candidate.id || !finite3(candidate.position)) continue;
    let axis: [number, number, number] | null = null;
    if (candidate.axis !== undefined && finite3(candidate.axis)) {
      const length = Math.hypot(...candidate.axis);
      if (length > 1e-12)
        axis = [candidate.axis[0] / length, candidate.axis[1] / length, candidate.axis[2] / length];
    }
    // A hole axis is its direction: without one there is no line to
    // project onto, so the candidate cannot snap.
    if (candidate.kind === 'hole-axis' && axis === null) continue;
    if (candidate.kind === 'vertex') axis = null;
    const origin: [number, number, number] =
      candidate.kind === 'hole-axis' && axis !== null
        ? (() => {
            const along =
              (point[0] - candidate.position[0]) * axis[0] +
              (point[1] - candidate.position[1]) * axis[1] +
              (point[2] - candidate.position[2]) * axis[2];
            return [
              candidate.position[0] + axis[0] * along,
              candidate.position[1] + axis[1] * along,
              candidate.position[2] + axis[2] * along,
            ];
          })()
        : [...candidate.position];
    const distanceMm = Math.hypot(point[0] - origin[0], point[1] - origin[1], point[2] - origin[2]);
    if (distanceMm > toleranceMm) continue;
    const snap = { candidateId: candidate.id, kind: candidate.kind, origin, axis, distanceMm };
    if (
      best === null ||
      distanceMm < best.distanceMm - 1e-9 ||
      (Math.abs(distanceMm - best.distanceMm) <= 1e-9 &&
        (priority < best.priority ||
          (priority === best.priority && candidate.id < best.candidateId)))
    )
      best = { ...snap, priority };
  }
  if (best === null) return null;
  const { priority: _priority, ...snap } = best;
  return snap;
}
