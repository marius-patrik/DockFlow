/**
 * Delete-face-with-heal resolution (Fusion parity §4 dress-up/modify and
 * §9 direct modelling: "Delete face with heal (patch gap)"). Pure engine
 * shared by the panel, the cad.dressUp.deleteFaceHeal procedure
 * (auto-MCP) and tests; it resolves deleting one face into a heal plan
 * the kernel can apply, so a viewport pick, a typed request and an agent
 * call all land on the same numbers. Units mm. Fail-closed: junk,
 * ambiguity and unhealable gaps refuse by name, nothing is silently
 * approximated. Kernel patch application and viewport face picking
 * remain panel/kernel work.
 *
 * Two heal strategies, as in Fusion:
 * - extend: every neighbour is planar, so the neighbouring faces grow
 *   until consecutive neighbour planes intersect; the healed loop is
 *   the polygon of triple-plane intersection vertices (the deleted
 *   face disappears entirely, e.g. removing a chamfer or a fillet land
 *   restores the sharp corner).
 * - patch: the boundary loop is filled with a patch surface (planar
 *   when the loop is planar, otherwise a centroid fan reported as
 *   faceted); g1 continuity is reported per edge against the neighbour
 *   plane where one is known.
 * Mode `auto` prefers extend and falls back to patch, naming why.
 */

export type Vec3 = [number, number, number];

export type DeleteFaceHealMode = 'auto' | 'extend' | 'patch';
export type DeleteFaceHealStrategy = 'extend' | 'patch';
export type FaceKind = 'planar' | 'cylindrical' | 'spherical' | 'freeform';

export interface HealNeighbour {
  id: string;
  kind: FaceKind;
  /** Supporting plane for planar neighbours (point on plane + normal). */
  plane?: { point: Vec3; normal: Vec3 } | undefined;
}

export interface DeleteFaceHealInput {
  /** Kind of the face being deleted. */
  faceKind: FaceKind;
  /**
   * Boundary loop of the deleted face, ordered, not repeating the first
   * point at the end. Neighbour i shares edge boundary[i] -> boundary[i+1].
   */
  boundary: Vec3[];
  neighbours: HealNeighbour[];
  mode?: DeleteFaceHealMode | undefined;
  /** Patch continuity requested; extend is always g0 at the new edges. */
  continuity?: 'g0' | 'g1' | undefined;
  /** Refuse when the gap span (boundary bbox diagonal) exceeds this. */
  maxGap?: number | undefined;
  /**
   * Extend refusal bound: a healed vertex may sit at most this multiple
   * of the gap span from the loop centroid. Default 2.
   */
  maxExtensionFactor?: number | undefined;
}

export interface ResolvedDeleteFaceHeal {
  ok: boolean;
  /** Null when refused before a strategy could be chosen. */
  strategy: DeleteFaceHealStrategy | null;
  /** Healed loop: triple-plane vertices (extend) or the boundary (patch). */
  healedLoop: Vec3[];
  /** Area enclosed by the deleted face boundary loop (Newell). */
  removedArea: number;
  /** Area of the healed loop / patch fan. */
  healedArea: number;
  /** healedArea - removedArea. */
  areaDelta: number;
  /** Boundary bbox diagonal. */
  gapSpan: number;
  /** Max distance of boundary points from the loop's best-fit plane. */
  loopPlanarityDeviation: number;
  /** Extend only: per-neighbour growth distance of its shared edge. */
  extensionDistances: { neighbourId: string; distance: number }[];
  /** Patch only: fan triangle count and whether the fill is faceted. */
  patch: { triangles: number; faceted: boolean } | null;
  /** Patch g1: angle (deg) between patch edge plane and neighbour plane. */
  tangentDeviations: { neighbourId: string; angleDeg: number | null }[];
  refusals: string[];
  warnings: string[];
}

export const DELETE_FACE_HEAL_MODES: DeleteFaceHealMode[] = ['auto', 'extend', 'patch'];
export const MAX_HEAL_BOUNDARY_POINTS = 256;

const finiteVec = (value: unknown): value is Vec3 =>
  Array.isArray(value) &&
  value.length === 3 &&
  value.every((component) => typeof component === 'number' && Number.isFinite(component));

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const length = (a: Vec3): number => Math.sqrt(dot(a, a));
const round6 = (value: number): number => Math.round(value * 1e6) / 1e6 || 0;
const roundVec = (a: Vec3): Vec3 => [round6(a[0]), round6(a[1]), round6(a[2])];

/** Newell normal (magnitude = 2 * loop area) and centroid of a loop. */
function loopGeometry(loop: Vec3[]): { normal: Vec3; centroid: Vec3; area: number } {
  let normal: Vec3 = [0, 0, 0];
  let centroid: Vec3 = [0, 0, 0];
  for (let i = 0; i < loop.length; i++) {
    const current = loop[i] as Vec3;
    const next = loop[(i + 1) % loop.length] as Vec3;
    normal = add(normal, cross(current, next));
    centroid = add(centroid, current);
  }
  centroid = scale(centroid, 1 / loop.length);
  return { normal, centroid, area: length(normal) / 2 };
}

/** Intersection point of three planes n·x = d, null when (near-)singular. */
function triplePlaneIntersection(planes: { normal: Vec3; d: number }[]): Vec3 | null {
  const [p0, p1, p2] = planes as [
    { normal: Vec3; d: number },
    { normal: Vec3; d: number },
    { normal: Vec3; d: number },
  ];
  const determinant = dot(p0.normal, cross(p1.normal, p2.normal));
  if (Math.abs(determinant) < 1e-12) return null;
  const term = add(
    add(scale(cross(p1.normal, p2.normal), p0.d), scale(cross(p2.normal, p0.normal), p1.d)),
    scale(cross(p0.normal, p1.normal), p2.d),
  );
  return scale(term, 1 / determinant);
}

type NeighbourPlane = { normal: Vec3; d: number } | null;

/**
 * Extend strategy: healed vertex i is where neighbour planes i-1, i,
 * i+1 meet, so extended neighbours i and i+1 share the healed edge
 * from vertex i to vertex i+1 and the deleted face is gone. Parallel
 * neighbour planes (e.g. opposite walls of a box) never meet, so
 * extend refuses and patch is the honest heal there.
 */
function tryExtendHeal(
  boundary: Vec3[],
  planes: NeighbourPlane[],
  centroid: Vec3,
  gapSpan: number,
  maxExtensionFactor: number,
): { loop: Vec3[]; extensions: number[] } | { refusal: string } {
  if (planes.some((plane) => plane === null)) {
    return { refusal: 'extend-needs-planar-neighbours' };
  }
  const solid = planes as { normal: Vec3; d: number }[];
  const loop: Vec3[] = [];
  for (let i = 0; i < boundary.length; i++) {
    const vertex = triplePlaneIntersection([
      solid[(i + boundary.length - 1) % boundary.length] as { normal: Vec3; d: number },
      solid[i] as { normal: Vec3; d: number },
      solid[(i + 1) % boundary.length] as { normal: Vec3; d: number },
    ]);
    if (!vertex) return { refusal: 'extend-planes-parallel' };
    if (length(sub(vertex, centroid)) > maxExtensionFactor * gapSpan) {
      return { refusal: 'extend-vertex-too-far' };
    }
    loop.push(vertex);
  }
  if (boundary.length === 3) {
    // Triangular loop (chamfer / corner cut): all three triple
    // intersections are the restored corner point, healed area zero.
    const corner = loop[0] as Vec3;
    const extensions = boundary.map((_, i) => {
      const oldMid = scale(
        add(boundary[i] as Vec3, boundary[(i + 1) % boundary.length] as Vec3),
        0.5,
      );
      return round6(length(sub(corner, oldMid)));
    });
    return { loop: [corner], extensions };
  }
  for (let i = 0; i < loop.length; i++) {
    const edge = length(sub(loop[(i + 1) % loop.length] as Vec3, loop[i] as Vec3));
    if (edge < 1e-9) return { refusal: 'extend-degenerate-healed-edge' };
  }
  const extensions = boundary.map((_, i) => {
    const oldMid = scale(
      add(boundary[i] as Vec3, boundary[(i + 1) % boundary.length] as Vec3),
      0.5,
    );
    const newMid = scale(add(loop[i] as Vec3, loop[(i + 1) % loop.length] as Vec3), 0.5);
    return round6(length(sub(newMid, oldMid)));
  });
  return { loop, extensions };
}

/** Named refusals for junk input; empty when the request is well-formed. */
function validateHealInput(
  mode: DeleteFaceHealMode,
  continuity: string,
  boundary: Vec3[],
  neighbours: HealNeighbour[],
): string[] {
  const refusals: string[] = [];
  if (!DELETE_FACE_HEAL_MODES.includes(mode)) refusals.push('unknown-mode');
  if (continuity !== 'g0' && continuity !== 'g1') refusals.push('unknown-continuity');
  if (boundary.length < 3) refusals.push('boundary-too-few-points');
  if (boundary.length > MAX_HEAL_BOUNDARY_POINTS) refusals.push('boundary-too-many-points');
  if (boundary.some((point) => !finiteVec(point))) refusals.push('boundary-non-finite-point');
  if (refusals.length > 0) return refusals;
  for (let i = 0; i < boundary.length; i++) {
    const current = boundary[i] as Vec3;
    const next = boundary[(i + 1) % boundary.length] as Vec3;
    if (length(sub(next, current)) < 1e-9) {
      refusals.push('boundary-duplicate-consecutive-point');
      break;
    }
  }
  if (neighbours.length !== boundary.length) refusals.push('neighbour-count-mismatch');
  const neighbourIds = neighbours.map((neighbour) => neighbour.id);
  if (new Set(neighbourIds).size !== neighbourIds.length) {
    refusals.push('neighbour-duplicate-id');
  }
  return refusals;
}

/** Normalised neighbour planes, null where a neighbour has no usable plane. */
function neighbourPlanes(neighbours: HealNeighbour[]): NeighbourPlane[] {
  return neighbours.map((neighbour) => {
    if (neighbour.kind !== 'planar' || !neighbour.plane) return null;
    const { point, normal: planeNormal } = neighbour.plane;
    if (!finiteVec(point) || !finiteVec(planeNormal)) return null;
    const magnitude = length(planeNormal);
    if (magnitude < 1e-12) return null;
    const unit = scale(planeNormal, 1 / magnitude);
    return { normal: unit, d: dot(unit, point) };
  });
}

export function deleteFaceHealCatalogue() {
  return {
    modes: DELETE_FACE_HEAL_MODES,
    strategies: ['extend', 'patch'] as DeleteFaceHealStrategy[],
    faceKinds: ['planar', 'cylindrical', 'spherical', 'freeform'] as FaceKind[],
    maxBoundaryPoints: MAX_HEAL_BOUNDARY_POINTS,
    defaultMaxExtensionFactor: 2,
  };
}

export function resolveDeleteFaceHeal(input: DeleteFaceHealInput): ResolvedDeleteFaceHeal {
  const refusals: string[] = [];
  const warnings: string[] = [];
  const mode = input.mode ?? 'auto';
  const continuity = input.continuity ?? 'g0';
  const boundary = Array.isArray(input.boundary) ? input.boundary : [];
  const neighbours = Array.isArray(input.neighbours) ? input.neighbours : [];

  const refused = (partial: Partial<ResolvedDeleteFaceHeal> = {}): ResolvedDeleteFaceHeal => ({
    ok: false,
    strategy: null,
    healedLoop: [],
    removedArea: 0,
    healedArea: 0,
    areaDelta: 0,
    gapSpan: 0,
    loopPlanarityDeviation: 0,
    extensionDistances: [],
    patch: null,
    tangentDeviations: [],
    refusals,
    warnings,
    ...partial,
  });

  refusals.push(...validateHealInput(mode, continuity, boundary, neighbours));
  if (refusals.length > 0) return refused();

  const { normal, centroid, area: removedArea } = loopGeometry(boundary);
  if (removedArea < 1e-9) return refused({ refusals: [...refusals, 'degenerate-loop-area'] });
  const unitNormal = scale(normal, 1 / length(normal));
  const loopPlanarityDeviation = Math.max(
    ...boundary.map((point) => Math.abs(dot(sub(point, centroid), unitNormal))),
  );
  const mins: Vec3 = [Infinity, Infinity, Infinity];
  const maxs: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const point of boundary) {
    for (let axis = 0; axis < 3; axis++) {
      mins[axis] = Math.min(mins[axis] as number, point[axis] as number);
      maxs[axis] = Math.max(maxs[axis] as number, point[axis] as number);
    }
  }
  const gapSpan = length(sub(maxs, mins));
  const geometry = {
    removedArea: round6(removedArea),
    gapSpan: round6(gapSpan),
    loopPlanarityDeviation: round6(loopPlanarityDeviation),
  };
  if (input.maxGap !== undefined) {
    if (!Number.isFinite(input.maxGap) || input.maxGap <= 0) {
      return refused({ ...geometry, refusals: [...refusals, 'max-gap-invalid'] });
    }
    if (gapSpan > input.maxGap) {
      return refused({ ...geometry, refusals: [...refusals, 'max-gap-exceeded'] });
    }
  }
  const maxExtensionFactor = input.maxExtensionFactor ?? 2;
  if (!Number.isFinite(maxExtensionFactor) || maxExtensionFactor <= 0) {
    return refused({ ...geometry, refusals: [...refusals, 'max-extension-factor-invalid'] });
  }

  const planes = neighbourPlanes(neighbours);

  if (mode === 'extend' || mode === 'auto') {
    const extended = tryExtendHeal(boundary, planes, centroid, gapSpan, maxExtensionFactor);
    if ('loop' in extended) {
      const healedArea = loopGeometry(extended.loop).area;
      return {
        ok: true,
        strategy: 'extend',
        healedLoop: extended.loop.map(roundVec),
        ...geometry,
        healedArea: round6(healedArea),
        areaDelta: round6(healedArea - removedArea),
        extensionDistances: neighbours.map((neighbour, i) => ({
          neighbourId: neighbour.id,
          distance: extended.extensions[i] as number,
        })),
        patch: null,
        tangentDeviations: [],
        refusals,
        warnings,
      };
    }
    if (mode === 'extend') {
      return refused({ ...geometry, refusals: [...refusals, extended.refusal] });
    }
    warnings.push(`extend-unavailable:${extended.refusal}`);
  }

  // Patch strategy: fill the loop, planar or centroid-fan faceted.
  const faceted = loopPlanarityDeviation > 1e-6 * Math.max(gapSpan, 1);
  let fanArea = 0;
  for (let i = 0; i < boundary.length; i++) {
    const a = boundary[i] as Vec3;
    const b = boundary[(i + 1) % boundary.length] as Vec3;
    fanArea += length(cross(sub(a, centroid), sub(b, centroid))) / 2;
  }
  if (faceted) warnings.push('patch-faceted-non-planar-loop');
  const tangentDeviations =
    continuity === 'g1'
      ? neighbours.map((neighbour, i) => {
          const plane = planes[i];
          if (!plane) return { neighbourId: neighbour.id, angleDeg: null };
          const cosine = Math.min(1, Math.abs(dot(unitNormal, plane.normal)));
          return {
            neighbourId: neighbour.id,
            angleDeg: round6((Math.acos(cosine) * 180) / Math.PI),
          };
        })
      : [];
  if (continuity === 'g1' && tangentDeviations.some((entry) => entry.angleDeg === null)) {
    warnings.push('patch-g1-unverifiable-for-non-planar-neighbour');
  }
  return {
    ok: true,
    strategy: 'patch',
    healedLoop: boundary.map(roundVec),
    ...geometry,
    healedArea: round6(fanArea),
    areaDelta: round6(fanArea - removedArea),
    extensionDistances: [],
    patch: { triangles: boundary.length, faceted },
    tangentDeviations,
    refusals,
    warnings,
  };
}
