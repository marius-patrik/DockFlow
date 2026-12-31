/**
 * Boundary fill engine (Fusion parity §4/§5): enclosed volumes formed
 * by boundary surfaces/planes become a solid, with per-cell selection.
 * Pure + junk-tolerant (never throws), shared by the cad.surface.*
 * procedures (auto-MCP) and tests. Units are mm.
 *
 * Scope, stated plainly: planar boundaries are solved exactly as a
 * convex half-space intersection — vertices from plane triples, faces
 * ordered on each boundary plane, volume/centroid/area by signed
 * tetrahedron fan. Enclosed voids (inner boundary sets fully inside
 * the outer cell) are subtracted; several candidate cells can be
 * evaluated and only the selected ones summed, with overlap between
 * selected cells diagnosed instead of silently double-counted.
 * Curved (non-planar) surface boundaries are not approximated here:
 * they remain kernel work, and a cell that is open, contradictory or
 * degenerate is reported as such rather than filled.
 */

export type Vec3 = [number, number, number];

/** Which side of the boundary plane is the solid interior. */
export const BOUNDARY_FILL_SIDES = ['inside-negative', 'inside-positive'] as const;
export type BoundaryFillSide = (typeof BOUNDARY_FILL_SIDES)[number];

export interface BoundaryPlaneInput {
  id?: string | undefined;
  /** A point on the plane (mm). Ignored when `offset` is given. */
  point?: Vec3 | undefined;
  /** Plane normal; outward by default (`inside-negative`). */
  normal: Vec3;
  /** Signed offset d with normal·x = d, in the input normal's frame. */
  offset?: number | undefined;
  side?: BoundaryFillSide | undefined;
}

export interface BoundaryFillInput {
  boundaries: BoundaryPlaneInput[];
  /** Inner enclosed volumes to leave hollow (subtracted when inside). */
  voids?: BoundaryPlaneInput[][] | undefined;
  toleranceMm?: number | undefined;
}

export interface BoundaryFillCellInput extends BoundaryFillInput {
  id?: string | undefined;
  /** Fusion lets the user pick which enclosed cells fill. Default true. */
  selected?: boolean | undefined;
}

export interface BoundaryFillFace {
  boundaryId: string;
  /** Outward unit normal. */
  normal: Vec3;
  areaMm2: number;
  centroid: Vec3;
  /** Polygon vertices ordered counter-clockwise seen from outside. */
  polygon: Vec3[];
}

export interface BoundaryFillDiagnostic {
  code:
    | 'invalid-boundary'
    | 'duplicate-boundary'
    | 'redundant-boundary'
    | 'too-few-boundaries'
    | 'unbounded'
    | 'empty'
    | 'degenerate'
    | 'void-not-enclosed'
    | 'void-outside'
    | 'void-partial-overlap'
    | 'cells-overlap';
  message: string;
  boundaryId?: string;
}

export interface BoundaryFillResult {
  /** True only when the boundaries enclose a positive-volume solid. */
  enclosed: boolean;
  /** Net volume (outer minus subtracted voids); null when not enclosed. */
  volumeMm3: number | null;
  outerVolumeMm3: number | null;
  voidVolumeMm3: number;
  surfaceAreaMm2: number | null;
  centroid: Vec3 | null;
  bounds: { min: Vec3; max: Vec3 } | null;
  vertices: Vec3[];
  faces: BoundaryFillFace[];
  /** Boundaries contributing no face (never the limiting surface). */
  redundantBoundaryIds: string[];
  diagnostics: BoundaryFillDiagnostic[];
}

export interface BoundaryFillCellsResult {
  cells: (BoundaryFillResult & { id: string; selected: boolean })[];
  /** Sum over selected enclosed cells; null when none enclose. */
  filledVolumeMm3: number | null;
  filledCellIds: string[];
  diagnostics: BoundaryFillDiagnostic[];
}

const MAX_BOUNDARIES = 256;
const MAX_CELLS = 64;

interface Plane {
  id: string;
  /** Outward unit normal; interior is n·x <= d. */
  n: Vec3;
  d: number;
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const length = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
const isFiniteVec = (v: unknown): v is Vec3 =>
  Array.isArray(v) && v.length === 3 && v.every((c) => typeof c === 'number' && Number.isFinite(c));

function normalizePlanes(
  raw: BoundaryPlaneInput[] | undefined,
  diagnostics: BoundaryFillDiagnostic[],
): Plane[] {
  const planes: Plane[] = [];
  const list = Array.isArray(raw) ? raw.slice(0, MAX_BOUNDARIES) : [];
  list.forEach((entry, index) => {
    const id =
      typeof entry?.id === 'string' && entry.id.trim()
        ? entry.id.trim().slice(0, 100)
        : `boundary-${index + 1}`;
    if (!entry || !isFiniteVec(entry.normal) || length(entry.normal) < 1e-12) {
      diagnostics.push({
        code: 'invalid-boundary',
        message: `boundary ${id} has no usable normal and was ignored`,
        boundaryId: id,
      });
      return;
    }
    const unit = scale(entry.normal, 1 / length(entry.normal));
    let d: number;
    if (typeof entry.offset === 'number' && Number.isFinite(entry.offset)) {
      d = entry.offset / length(entry.normal);
    } else if (isFiniteVec(entry.point)) {
      d = dot(unit, entry.point);
    } else {
      diagnostics.push({
        code: 'invalid-boundary',
        message: `boundary ${id} needs a point on the plane or an offset`,
        boundaryId: id,
      });
      return;
    }
    // Default: the given normal points out of the solid.
    const flip = entry.side === 'inside-positive';
    const plane: Plane = flip ? { id, n: scale(unit, -1), d: -d } : { id, n: unit, d };
    const duplicate = planes.find(
      (p) => length(sub(p.n, plane.n)) < 1e-9 && Math.abs(p.d - plane.d) < 1e-7,
    );
    if (duplicate) {
      diagnostics.push({
        code: 'duplicate-boundary',
        message: `boundary ${id} duplicates ${duplicate.id} and was ignored`,
        boundaryId: id,
      });
      return;
    }
    planes.push(plane);
  });
  return planes;
}

/**
 * The intersection is bounded iff its recession cone {v : n·v <= 0}
 * is trivial. A non-trivial polyhedral cone has an extreme ray where
 * two independent constraints are tight, i.e. along a cross product
 * of two normals; rank-deficient normal sets leave a free direction.
 */
function normalsSpan(planes: Plane[]): boolean {
  return planes.some((pi, i) =>
    planes
      .slice(i + 1)
      .some((pj, j) =>
        planes.slice(i + j + 2).some((pk) => Math.abs(dot(pi.n, cross(pj.n, pk.n))) > 1e-9),
      ),
  );
}

function hasRecessionRay(planes: Plane[]): boolean {
  return planes.some((pi, i) =>
    planes.slice(i + 1).some((pj) => {
      const ray = cross(pi.n, pj.n);
      const len = length(ray);
      if (len < 1e-12) return false;
      return [1, -1].some((sign) => {
        const v = scale(ray, sign / len);
        return planes.every((plane) => dot(plane.n, v) <= 1e-9);
      });
    }),
  );
}

function isBounded(planes: Plane[]): boolean {
  return normalsSpan(planes) && !hasRecessionRay(planes);
}

function feasibleVertices(planes: Plane[], tol: number): Vec3[] {
  const vertices: Vec3[] = [];
  for (let i = 0; i < planes.length; i++) {
    for (let j = i + 1; j < planes.length; j++) {
      for (let k = j + 1; k < planes.length; k++) {
        const a = planes[i];
        const b = planes[j];
        const c = planes[k];
        if (!a || !b || !c) continue;
        const bc = cross(b.n, c.n);
        const det = dot(a.n, bc);
        if (Math.abs(det) < 1e-12) continue;
        const solved = scale(
          add(add(scale(bc, a.d), scale(cross(c.n, a.n), b.d)), scale(cross(a.n, b.n), c.d)),
          1 / det,
        );
        // Normalise -0 so bounds/vertices compare and serialise cleanly.
        const vertex: Vec3 = [solved[0] + 0, solved[1] + 0, solved[2] + 0];
        if (!planes.every((p) => dot(p.n, vertex) <= p.d + tol)) continue;
        if (!vertices.some((v) => length(sub(v, vertex)) <= tol)) vertices.push(vertex);
      }
    }
  }
  return vertices;
}

function faceFor(plane: Plane, vertices: Vec3[], tol: number): BoundaryFillFace | null {
  const onPlane = vertices.filter((v) => Math.abs(dot(plane.n, v) - plane.d) <= tol);
  if (onPlane.length < 3) return null;
  const centroid = scale(
    onPlane.reduce<Vec3>((sum, v) => add(sum, v), [0, 0, 0]),
    1 / onPlane.length,
  );
  const seed: Vec3 = Math.abs(plane.n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const u = scale(cross(seed, plane.n), 1 / length(cross(seed, plane.n)));
  const w = cross(plane.n, u);
  const polygon = [...onPlane].sort(
    (p, q) =>
      Math.atan2(dot(sub(p, centroid), w), dot(sub(p, centroid), u)) -
      Math.atan2(dot(sub(q, centroid), w), dot(sub(q, centroid), u)),
  );
  // Signed area vector; flip so it points along the outward normal.
  let areaVec: Vec3 = [0, 0, 0];
  for (let i = 0; i < polygon.length; i++) {
    const current = polygon[i];
    const next = polygon[(i + 1) % polygon.length];
    if (current && next) areaVec = add(areaVec, cross(current, next));
  }
  areaVec = scale(areaVec, 0.5);
  if (dot(areaVec, plane.n) < 0) {
    polygon.reverse();
    areaVec = scale(areaVec, -1);
  }
  const areaMm2 = length(areaVec);
  if (areaMm2 <= tol * tol) return null;
  return { boundaryId: plane.id, normal: plane.n, areaMm2, centroid, polygon };
}

interface Solid {
  volume: number;
  area: number;
  centroid: Vec3;
  vertices: Vec3[];
  faces: BoundaryFillFace[];
}

function solveCell(
  planes: Plane[],
  tol: number,
  diagnostics: BoundaryFillDiagnostic[],
): Solid | null {
  if (planes.length < 4) {
    diagnostics.push({
      code: 'too-few-boundaries',
      message: `at least 4 boundary planes are needed to enclose a volume, got ${planes.length}`,
    });
    return null;
  }
  if (!isBounded(planes)) {
    diagnostics.push({
      code: 'unbounded',
      message: 'boundaries do not enclose a volume: the region is open in some direction',
    });
    return null;
  }
  const vertices = feasibleVertices(planes, tol);
  if (vertices.length === 0) {
    diagnostics.push({
      code: 'empty',
      message: 'boundaries contradict each other: no point satisfies all of them',
    });
    return null;
  }
  const faces = planes
    .map((plane) => faceFor(plane, vertices, tol))
    .filter((face): face is BoundaryFillFace => face !== null);
  let volume = 0;
  let centroidAcc: Vec3 = [0, 0, 0];
  for (const face of faces) {
    for (let i = 1; i + 1 < face.polygon.length; i++) {
      const a = face.polygon[0];
      const b = face.polygon[i];
      const c = face.polygon[i + 1];
      if (!a || !b || !c) continue;
      const tetra = dot(a, cross(b, c)) / 6;
      volume += tetra;
      centroidAcc = add(centroidAcc, scale(add(add(a, b), c), tetra / 4));
    }
  }
  if (vertices.length < 4 || faces.length < 4 || volume <= tol ** 3) {
    diagnostics.push({
      code: 'degenerate',
      message: 'boundaries meet in a flat or sliver region with no usable volume',
    });
    return null;
  }
  return {
    volume,
    area: faces.reduce((sum, face) => sum + face.areaMm2, 0),
    centroid: scale(centroidAcc, 1 / volume),
    vertices,
    faces,
  };
}

/** Separating-axis overlap test for two convex vertex sets. */
function convexOverlap(a: Solid, b: Solid, tol: number): boolean {
  const axes = [...a.faces.map((f) => f.normal), ...b.faces.map((f) => f.normal)];
  for (const axis of axes) {
    const projA = a.vertices.map((v) => dot(axis, v));
    const projB = b.vertices.map((v) => dot(axis, v));
    if (Math.max(...projA) < Math.min(...projB) - tol) return false;
    if (Math.max(...projB) < Math.min(...projA) - tol) return false;
  }
  return true;
}

export function boundaryFillCatalogue() {
  return {
    sides: BOUNDARY_FILL_SIDES,
    boundaryKinds: ['plane'] as const,
    supports: ['enclosed-cell', 'void-subtraction', 'cell-selection', 'point-classification'],
    limitations: [
      'planar boundaries solved exactly; curved surface boundaries remain kernel work',
      'one convex cell per boundary set; non-convex enclosures are modelled as several cells',
    ],
  };
}

/** Fill one enclosed cell, optionally leaving enclosed voids hollow. */
export function resolveBoundaryFill(input: BoundaryFillInput): BoundaryFillResult {
  const diagnostics: BoundaryFillDiagnostic[] = [];
  const tol =
    typeof input?.toleranceMm === 'number' && Number.isFinite(input.toleranceMm)
      ? Math.min(1, Math.max(1e-9, input.toleranceMm))
      : 1e-7;
  const planes = normalizePlanes(input?.boundaries, diagnostics);
  const outer = solveCell(planes, tol, diagnostics);
  if (!outer) {
    return {
      enclosed: false,
      volumeMm3: null,
      outerVolumeMm3: null,
      voidVolumeMm3: 0,
      surfaceAreaMm2: null,
      centroid: null,
      bounds: null,
      vertices: [],
      faces: [],
      redundantBoundaryIds: [],
      diagnostics,
    };
  }
  const faced = new Set(outer.faces.map((face) => face.boundaryId));
  const redundantBoundaryIds = planes.filter((p) => !faced.has(p.id)).map((p) => p.id);
  for (const id of redundantBoundaryIds) {
    diagnostics.push({
      code: 'redundant-boundary',
      message: `boundary ${id} never limits the enclosed volume`,
      boundaryId: id,
    });
  }

  let voidVolume = 0;
  let voidArea = 0;
  let centroidAcc = scale(outer.centroid, outer.volume);
  const voids = Array.isArray(input?.voids) ? input.voids.slice(0, MAX_CELLS) : [];
  voids.forEach((voidBoundaries, index) => {
    const voidDiagnostics: BoundaryFillDiagnostic[] = [];
    const voidPlanes = normalizePlanes(voidBoundaries, voidDiagnostics);
    const voidSolid = solveCell(voidPlanes, tol, voidDiagnostics);
    if (!voidSolid) {
      diagnostics.push({
        code: 'void-not-enclosed',
        message: `void ${index + 1} does not enclose a volume and was not subtracted`,
      });
      return;
    }
    const contained = voidSolid.vertices.every((v) =>
      planes.every((p) => dot(p.n, v) <= p.d + tol),
    );
    if (!contained) {
      diagnostics.push({
        code: convexOverlap(outer, voidSolid, tol) ? 'void-partial-overlap' : 'void-outside',
        message: convexOverlap(outer, voidSolid, tol)
          ? `void ${index + 1} crosses the outer boundary and was not subtracted`
          : `void ${index + 1} lies outside the filled cell and was not subtracted`,
      });
      return;
    }
    voidVolume += voidSolid.volume;
    voidArea += voidSolid.area;
    centroidAcc = sub(centroidAcc, scale(voidSolid.centroid, voidSolid.volume));
  });

  const volume = outer.volume - voidVolume;
  const min: Vec3 = [
    Math.min(...outer.vertices.map((v) => v[0])),
    Math.min(...outer.vertices.map((v) => v[1])),
    Math.min(...outer.vertices.map((v) => v[2])),
  ];
  const max: Vec3 = [
    Math.max(...outer.vertices.map((v) => v[0])),
    Math.max(...outer.vertices.map((v) => v[1])),
    Math.max(...outer.vertices.map((v) => v[2])),
  ];
  return {
    enclosed: volume > 0,
    volumeMm3: volume,
    outerVolumeMm3: outer.volume,
    voidVolumeMm3: voidVolume,
    surfaceAreaMm2: outer.area + voidArea,
    centroid: volume > 0 ? scale(centroidAcc, 1 / volume) : null,
    bounds: { min, max },
    vertices: outer.vertices,
    faces: outer.faces,
    redundantBoundaryIds,
    diagnostics,
  };
}

/** Evaluate candidate cells; sum only the selected enclosed ones. */
export function resolveBoundaryFillCells(cells: BoundaryFillCellInput[]): BoundaryFillCellsResult {
  const list = Array.isArray(cells) ? cells.slice(0, MAX_CELLS) : [];
  const evaluated = list.map((cell, index) => ({
    ...resolveBoundaryFill(cell ?? { boundaries: [] }),
    id:
      typeof cell?.id === 'string' && cell.id.trim()
        ? cell.id.trim().slice(0, 100)
        : `cell-${index + 1}`,
    selected: cell?.selected !== false,
  }));
  const diagnostics: BoundaryFillDiagnostic[] = [];
  const filled = evaluated.filter((cell) => cell.selected && cell.enclosed);
  // Overlap between filled cells would double-count material; name it.
  for (let i = 0; i < filled.length; i++) {
    const first = filled[i];
    if (!first) continue;
    for (let j = i + 1; j < filled.length; j++) {
      const second = filled[j];
      if (!second) continue;
      const a: Solid = {
        volume: first.outerVolumeMm3 ?? 0,
        area: 0,
        centroid: first.centroid ?? [0, 0, 0],
        vertices: first.vertices,
        faces: first.faces,
      };
      const b: Solid = { ...a, vertices: second.vertices, faces: second.faces };
      if (convexOverlap(a, b, 1e-7)) {
        diagnostics.push({
          code: 'cells-overlap',
          message: `selected cells ${first.id} and ${second.id} overlap; filled volume double-counts the intersection`,
        });
      }
    }
  }
  return {
    cells: evaluated,
    filledVolumeMm3:
      filled.length > 0 ? filled.reduce((sum, cell) => sum + (cell.volumeMm3 ?? 0), 0) : null,
    filledCellIds: filled.map((cell) => cell.id),
    diagnostics,
  };
}

/** Classify a point against a boundary set, with clearance to the nearest boundary. */
export function classifyBoundaryFillPoint(
  boundaries: BoundaryPlaneInput[],
  point: Vec3,
  toleranceMm = 1e-7,
): {
  state: 'inside' | 'on-boundary' | 'outside' | 'invalid';
  /** Signed clearance: positive inside, negative outside, 0 on a boundary. */
  clearanceMm: number | null;
  nearestBoundaryId: string | null;
} {
  const diagnostics: BoundaryFillDiagnostic[] = [];
  const planes = normalizePlanes(boundaries, diagnostics);
  if (planes.length === 0 || !isFiniteVec(point)) {
    return { state: 'invalid', clearanceMm: null, nearestBoundaryId: null };
  }
  const tol = Math.min(1, Math.max(1e-9, toleranceMm || 1e-7));
  let clearance = Number.POSITIVE_INFINITY;
  let nearest: string | null = null;
  for (const plane of planes) {
    const margin = plane.d - dot(plane.n, point);
    if (margin < clearance) {
      clearance = margin;
      nearest = plane.id;
    }
  }
  return {
    state: clearance < -tol ? 'outside' : clearance <= tol ? 'on-boundary' : 'inside',
    clearanceMm: clearance,
    nearestBoundaryId: nearest,
  };
}
