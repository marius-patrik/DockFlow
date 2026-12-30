import type { Vec3 } from './scene-types';

/**
 * Geometry Nodes curve/volume editing nodes (Blender parity §9,
 * PLAN row 66, third slice): Reverse Curve, Set Spline Cyclic,
 * Endpoint Selection, Curve of Point, Points to Curves, Fillet
 * Curve and the Quadrilateral curve primitive, plus the volume
 * grid operations Grid Boolean, Grid Clip and Grid Mean.
 *
 * The first slice (curve-volume-nodes.ts) owns primitives, sampling,
 * resample/trim and volume creation/distribution; the second
 * (curve-volume-conversions.ts) owns Fill Curve, Curve to Mesh, Set
 * Curve Normal, Mesh to Volume and Volume to Mesh. This slice is
 * the editing/assembly layer between them and duplicates neither.
 *
 * Inputs are structural: an evaluated spline is points with
 * per-point radius/tilt and a cyclic flag, a volume is one dense
 * float grid — the same shapes the earlier slices produce, so the
 * node-graph evaluator can pass values through without conversion.
 * Deterministic, capped, fail-closed with named issues: degenerate
 * input is refused by name, never silently coerced.
 *
 * Remains: wiring into the geometry-nodes catalogue/evaluator,
 * Set Spline Type/Resolution (needs unevaluated spline data),
 * Interpolate Curves, Deform Curves on Surface, Curve to Grease
 * Pencil, and the SDF grid family beyond boolean/clip/mean
 * (dilate/erode, gradient, divergence, advect).
 */

export const MAX_EDITING_POINTS = 100_000;
export const MAX_EDITING_GRID_CELLS = 262_144;
export const MAX_FILLET_COUNT = 256;

export interface EditingIssue {
  code:
    | 'empty-curve'
    | 'non-finite-point'
    | 'attribute-length-mismatch'
    | 'negative-radius'
    | 'too-many-points'
    | 'cyclic-needs-three-points'
    | 'parameter-invalid'
    | 'index-out-of-range'
    | 'grid-invalid'
    | 'grid-too-large'
    | 'grid-shape-mismatch';
  message: string;
}

export type EditingResult<T> =
  { ok: true; issues: []; value: T } | { ok: false; issues: EditingIssue[]; value: undefined };

const ok = <T>(value: T): EditingResult<T> => ({ ok: true, issues: [], value });
const fail = <T>(code: EditingIssue['code'], message: string): EditingResult<T> => ({
  ok: false,
  issues: [{ code, message }],
  value: undefined,
});

/** Evaluated curve spline: sampled points with per-point radius/tilt. */
export interface SplineValue {
  points: Vec3[];
  radius: number[];
  tilt: number[];
  cyclic: boolean;
}

/** Dense float grid (one named volume grid) in world space. */
export interface GridValue {
  name: string;
  resolution: [number, number, number];
  /** World position of the grid's minimum corner. */
  min: Vec3;
  voxelSize: number;
  background: number;
  /** Row-major values: (z * resY + y) * resX + x, cell-centred. */
  values: number[];
}

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const length = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
const lerpVec = (a: Vec3, b: Vec3, t: number): Vec3 => add(a, scale(sub(b, a), t));
const finiteVec = (v: Vec3): boolean => v.every((c) => Number.isFinite(c));

function validateSpline(curve: SplineValue): EditingIssue | undefined {
  if (curve.points.length === 0) return { code: 'empty-curve', message: 'Curve has no points.' };
  if (curve.points.length > MAX_EDITING_POINTS)
    return {
      code: 'too-many-points',
      message: `Curve has ${curve.points.length} points, cap is ${MAX_EDITING_POINTS}.`,
    };
  if (curve.radius.length !== curve.points.length || curve.tilt.length !== curve.points.length)
    return {
      code: 'attribute-length-mismatch',
      message: 'Radius/tilt must carry one value per point.',
    };
  for (let i = 0; i < curve.points.length; i++) {
    if (!finiteVec(curve.points[i] as Vec3))
      return { code: 'non-finite-point', message: `Point ${i} is not finite.` };
    const radius = curve.radius[i] as number;
    if (!Number.isFinite(radius) || radius < 0)
      return { code: 'negative-radius', message: `Radius ${i} must be finite and >= 0.` };
    if (!Number.isFinite(curve.tilt[i] as number))
      return { code: 'non-finite-point', message: `Tilt ${i} is not finite.` };
  }
  return undefined;
}

function validateGrid(grid: GridValue): EditingIssue | undefined {
  const [rx, ry, rz] = grid.resolution;
  if (
    ![rx, ry, rz].every((r) => Number.isInteger(r) && r >= 1) ||
    !finiteVec(grid.min) ||
    !Number.isFinite(grid.background) ||
    !Number.isFinite(grid.voxelSize) ||
    grid.voxelSize <= 0
  )
    return {
      code: 'grid-invalid',
      message: 'Grid resolution, min, voxel size and background must be valid.',
    };
  const cells = rx * ry * rz;
  if (cells > MAX_EDITING_GRID_CELLS)
    return {
      code: 'grid-too-large',
      message: `Grid has ${cells} cells, cap is ${MAX_EDITING_GRID_CELLS}.`,
    };
  if (grid.values.length !== cells)
    return {
      code: 'grid-invalid',
      message: `Grid carries ${grid.values.length} values for ${cells} cells.`,
    };
  for (let i = 0; i < grid.values.length; i++)
    if (!Number.isFinite(grid.values[i] as number))
      return { code: 'grid-invalid', message: `Grid value ${i} is not finite.` };
  return undefined;
}

const cloneSpline = (curve: SplineValue): SplineValue => ({
  points: curve.points.map((p) => [...p] as Vec3),
  radius: [...curve.radius],
  tilt: [...curve.tilt],
  cyclic: curve.cyclic,
});

/**
 * Reverse Curve: point order flips, radius/tilt travel with their
 * points, cyclic flag is preserved. Reversing twice is the identity.
 */
export function reverseCurve(curve: SplineValue): EditingResult<SplineValue> {
  const issue = validateSpline(curve);
  if (issue) return fail(issue.code, issue.message);
  return ok({
    points: [...curve.points].reverse().map((p) => [...p] as Vec3),
    radius: [...curve.radius].reverse(),
    tilt: [...curve.tilt].reverse(),
    cyclic: curve.cyclic,
  });
}

/**
 * Set Spline Cyclic: closing a spline needs at least three points
 * (a two-point loop would retrace itself); opening always succeeds.
 * No point is added or removed — cyclic is a flag on the spline.
 */
export function setSplineCyclic(curve: SplineValue, cyclic: boolean): EditingResult<SplineValue> {
  const issue = validateSpline(curve);
  if (issue) return fail(issue.code, issue.message);
  if (cyclic && curve.points.length < 3)
    return fail(
      'cyclic-needs-three-points',
      `Closing a spline needs at least 3 points, got ${curve.points.length}.`,
    );
  const next = cloneSpline(curve);
  next.cyclic = cyclic;
  return ok(next);
}

/**
 * Endpoint Selection: true for the first `startCount` and last
 * `endCount` points of an open spline. A cyclic spline has no
 * endpoints, so nothing is selected. Counts clamp to the spline.
 */
export function endpointSelection(
  curve: SplineValue,
  startCount: number,
  endCount: number,
): EditingResult<boolean[]> {
  const issue = validateSpline(curve);
  if (issue) return fail(issue.code, issue.message);
  if (
    !Number.isInteger(startCount) ||
    !Number.isInteger(endCount) ||
    startCount < 0 ||
    endCount < 0
  )
    return fail('parameter-invalid', 'Endpoint counts must be non-negative integers.');
  const n = curve.points.length;
  const selection = new Array<boolean>(n).fill(false);
  if (curve.cyclic) return ok(selection);
  for (let i = 0; i < Math.min(startCount, n); i++) selection[i] = true;
  for (let i = 0; i < Math.min(endCount, n); i++) selection[n - 1 - i] = true;
  return ok(selection);
}

/**
 * Curve of Point fields for a set of splines concatenated in order:
 * for every point, which curve it belongs to and its index within
 * that curve. This is the field pair the node outputs.
 */
export function curveOfPointFields(
  curves: SplineValue[],
): EditingResult<{ curveIndex: number[]; indexInCurve: number[] }> {
  const curveIndex: number[] = [];
  const indexInCurve: number[] = [];
  for (let c = 0; c < curves.length; c++) {
    const issue = validateSpline(curves[c] as SplineValue);
    if (issue) return fail(issue.code, `Curve ${c}: ${issue.message}`);
    const count = (curves[c] as SplineValue).points.length;
    if (curveIndex.length + count > MAX_EDITING_POINTS)
      return fail('too-many-points', `Point total exceeds cap ${MAX_EDITING_POINTS}.`);
    for (let i = 0; i < count; i++) {
      curveIndex.push(c);
      indexInCurve.push(i);
    }
  }
  return ok({ curveIndex, indexInCurve });
}

/** Single-point Curve of Point lookup over concatenated splines. */
export function curveOfPoint(
  curves: SplineValue[],
  pointIndex: number,
): EditingResult<{ curveIndex: number; indexInCurve: number }> {
  if (!Number.isInteger(pointIndex) || pointIndex < 0)
    return fail('index-out-of-range', `Point index ${pointIndex} is not a non-negative integer.`);
  const fields = curveOfPointFields(curves);
  if (!fields.ok) return fields;
  if (pointIndex >= fields.value.curveIndex.length)
    return fail(
      'index-out-of-range',
      `Point index ${pointIndex} is past the ${fields.value.curveIndex.length} points.`,
    );
  return ok({
    curveIndex: fields.value.curveIndex[pointIndex] as number,
    indexInCurve: fields.value.indexInCurve[pointIndex] as number,
  });
}

export interface CurvePointInput {
  position: Vec3;
  radius?: number;
  tilt?: number;
}

/**
 * Points to Curves: points sharing a group id become one spline,
 * ordered within the group by `weights` (Blender's Weight input;
 * ties keep input order). Groups appear in first-appearance order.
 * Without group ids every point joins a single spline; without
 * weights input order is kept.
 */
export function pointsToCurves(
  points: CurvePointInput[],
  groupIds?: number[],
  weights?: number[],
): EditingResult<SplineValue[]> {
  if (points.length === 0) return fail('empty-curve', 'No points to convert.');
  if (points.length > MAX_EDITING_POINTS)
    return fail('too-many-points', `${points.length} points exceeds cap ${MAX_EDITING_POINTS}.`);
  if (groupIds && groupIds.length !== points.length)
    return fail('attribute-length-mismatch', 'Group ids must carry one value per point.');
  if (weights && weights.length !== points.length)
    return fail('attribute-length-mismatch', 'Weights must carry one value per point.');
  for (let i = 0; i < points.length; i++) {
    const point = points[i] as CurvePointInput;
    if (!finiteVec(point.position)) return fail('non-finite-point', `Point ${i} is not finite.`);
    if (point.radius !== undefined && (!Number.isFinite(point.radius) || point.radius < 0))
      return fail('negative-radius', `Radius ${i} must be finite and >= 0.`);
    if (point.tilt !== undefined && !Number.isFinite(point.tilt))
      return fail('non-finite-point', `Tilt ${i} is not finite.`);
    if (groupIds && !Number.isInteger(groupIds[i] as number))
      return fail('parameter-invalid', `Group id ${i} must be an integer.`);
    if (weights && !Number.isFinite(weights[i] as number))
      return fail('parameter-invalid', `Weight ${i} must be finite.`);
  }
  const groups = new Map<number, number[]>();
  for (let i = 0; i < points.length; i++) {
    const group = groupIds ? (groupIds[i] as number) : 0;
    const bucket = groups.get(group);
    if (bucket) bucket.push(i);
    else groups.set(group, [i]);
  }
  const curves: SplineValue[] = [];
  for (const bucket of groups.values()) {
    const ordered = weights
      ? [...bucket].sort((a, b) => (weights[a] as number) - (weights[b] as number) || a - b)
      : bucket;
    curves.push({
      points: ordered.map((i) => [...(points[i] as CurvePointInput).position] as Vec3),
      radius: ordered.map((i) => (points[i] as CurvePointInput).radius ?? 1),
      tilt: ordered.map((i) => (points[i] as CurvePointInput).tilt ?? 0),
      cyclic: false,
    });
  }
  return ok(curves);
}

/**
 * Quadrilateral curve primitive (points mode): four corners joined
 * cyclically, each edge subdivided into `resolution` segments.
 * Corner points appear once; radius 1, tilt 0 throughout.
 */
export function curveQuadrilateral(
  corners: [Vec3, Vec3, Vec3, Vec3],
  resolution = 1,
): EditingResult<SplineValue> {
  if (!Number.isInteger(resolution) || resolution < 1)
    return fail('parameter-invalid', 'Resolution must be a positive integer.');
  if (resolution * 4 > MAX_EDITING_POINTS)
    return fail('too-many-points', `Resolution ${resolution} exceeds the point cap.`);
  for (let i = 0; i < 4; i++)
    if (!finiteVec(corners[i] as Vec3))
      return fail('non-finite-point', `Corner ${i} is not finite.`);
  const points: Vec3[] = [];
  for (let edge = 0; edge < 4; edge++) {
    const from = corners[edge] as Vec3;
    const to = corners[(edge + 1) % 4] as Vec3;
    for (let step = 0; step < resolution; step++) points.push(lerpVec(from, to, step / resolution));
  }
  return ok({
    points,
    radius: new Array<number>(points.length).fill(1),
    tilt: new Array<number>(points.length).fill(0),
    cyclic: true,
  });
}

export interface FilletOptions {
  /** Corner radius; 0 leaves the spline unchanged. */
  radius: number;
  /** Arc segments per filleted corner (Blender's Count). */
  count?: number;
  /** Clamp each fillet to half its shorter adjacent segment. */
  limitRadius?: boolean;
}

/**
 * Fillet Curve (poly mode): every interior vertex — every vertex of
 * a cyclic spline — is replaced by an arc of `count` segments
 * tangent to both adjacent edges, sampled on the quadratic Bézier
 * through the vertex (the standard poly-fillet approximation).
 * Collinear or degenerate corners pass through untouched; radius
 * and tilt interpolate across the arc. With `limitRadius` the trim
 * distance never exceeds half the shorter adjacent segment, so
 * neighbouring fillets cannot overlap.
 */
export function filletCurve(
  curve: SplineValue,
  options: FilletOptions,
): EditingResult<SplineValue> {
  const issue = validateSpline(curve);
  if (issue) return fail(issue.code, issue.message);
  const count = options.count ?? 1;
  if (!Number.isFinite(options.radius) || options.radius < 0)
    return fail('parameter-invalid', 'Fillet radius must be finite and >= 0.');
  if (!Number.isInteger(count) || count < 1 || count > MAX_FILLET_COUNT)
    return fail('parameter-invalid', `Fillet count must be an integer in 1..${MAX_FILLET_COUNT}.`);
  if (options.radius === 0 || curve.points.length < 3) return ok(cloneSpline(curve));

  const n = curve.points.length;
  const at = (i: number): Vec3 => curve.points[((i % n) + n) % n] as Vec3;
  const outPoints: Vec3[] = [];
  const outRadius: number[] = [];
  const outTilt: number[] = [];
  const push = (point: Vec3, radius: number, tilt: number): void => {
    outPoints.push(point);
    outRadius.push(radius);
    outTilt.push(tilt);
  };

  for (let i = 0; i < n; i++) {
    const vertex = at(i);
    const isEndpoint = !curve.cyclic && (i === 0 || i === n - 1);
    if (isEndpoint) {
      push([...vertex] as Vec3, curve.radius[i] as number, curve.tilt[i] as number);
      continue;
    }
    const prev = at(i - 1);
    const next = at(i + 1);
    const toPrev = sub(prev, vertex);
    const toNext = sub(next, vertex);
    const lenPrev = length(toPrev);
    const lenNext = length(toNext);
    if (lenPrev < 1e-12 || lenNext < 1e-12) {
      push([...vertex] as Vec3, curve.radius[i] as number, curve.tilt[i] as number);
      continue;
    }
    const dirPrev = scale(toPrev, 1 / lenPrev);
    const dirNext = scale(toNext, 1 / lenNext);
    const cosAngle = Math.max(-1, Math.min(1, dot(dirPrev, dirNext)));
    if (cosAngle < -0.999999) {
      // Straight-through corner: edges are collinear, nothing to round.
      push([...vertex] as Vec3, curve.radius[i] as number, curve.tilt[i] as number);
      continue;
    }
    const halfAngle = Math.acos(cosAngle) / 2;
    const tanHalf = Math.tan(halfAngle);
    if (tanHalf < 1e-9 || !Number.isFinite(tanHalf)) {
      // Straight-through (or fully folded) corner: nothing to round.
      push([...vertex] as Vec3, curve.radius[i] as number, curve.tilt[i] as number);
      continue;
    }
    let trim = options.radius / tanHalf;
    if (options.limitRadius ?? true) trim = Math.min(trim, lenPrev / 2, lenNext / 2);
    else trim = Math.min(trim, lenPrev, lenNext);
    const start = add(vertex, scale(dirPrev, trim));
    const end = add(vertex, scale(dirNext, trim));
    const prevIndex = (((i - 1) % n) + n) % n;
    const nextIndex = (i + 1) % n;
    const startT = trim / lenPrev;
    const endT = trim / lenNext;
    const radiusStart =
      (curve.radius[i] as number) * (1 - startT) + (curve.radius[prevIndex] as number) * startT;
    const radiusEnd =
      (curve.radius[i] as number) * (1 - endT) + (curve.radius[nextIndex] as number) * endT;
    const tiltStart =
      (curve.tilt[i] as number) * (1 - startT) + (curve.tilt[prevIndex] as number) * startT;
    const tiltEnd =
      (curve.tilt[i] as number) * (1 - endT) + (curve.tilt[nextIndex] as number) * endT;
    for (let step = 0; step <= count; step++) {
      const t = step / count;
      const a = lerpVec(start, vertex, t);
      const b = lerpVec(vertex, end, t);
      push(
        lerpVec(a, b, t),
        radiusStart * (1 - t) + radiusEnd * t,
        tiltStart * (1 - t) + tiltEnd * t,
      );
      if (outPoints.length > MAX_EDITING_POINTS)
        return fail('too-many-points', `Filleted curve exceeds cap ${MAX_EDITING_POINTS}.`);
    }
  }
  return ok({ points: outPoints, radius: outRadius, tilt: outTilt, cyclic: curve.cyclic });
}

function sameGridShape(a: GridValue, b: GridValue): boolean {
  return (
    a.resolution[0] === b.resolution[0] &&
    a.resolution[1] === b.resolution[1] &&
    a.resolution[2] === b.resolution[2] &&
    a.voxelSize === b.voxelSize &&
    a.min[0] === b.min[0] &&
    a.min[1] === b.min[1] &&
    a.min[2] === b.min[2]
  );
}

export type GridBooleanOperation = 'union' | 'intersection' | 'difference';

/**
 * Grid Boolean over signed-distance grids sharing one transform:
 * union is the pointwise minimum, intersection the maximum, and
 * difference A − B is max(A, −B) — the exact SDF CSG identities.
 * Mismatched transforms are refused rather than resampled silently.
 */
export function gridBoolean(
  a: GridValue,
  b: GridValue,
  operation: GridBooleanOperation,
): EditingResult<GridValue> {
  const issueA = validateGrid(a);
  if (issueA) return fail(issueA.code, `Grid A: ${issueA.message}`);
  const issueB = validateGrid(b);
  if (issueB) return fail(issueB.code, `Grid B: ${issueB.message}`);
  if (!sameGridShape(a, b))
    return fail(
      'grid-shape-mismatch',
      'Grid Boolean needs identical resolution, min corner and voxel size.',
    );
  const values = a.values.map((valueA, i) => {
    const valueB = b.values[i] as number;
    if (operation === 'union') return Math.min(valueA, valueB);
    if (operation === 'intersection') return Math.max(valueA, valueB);
    return Math.max(valueA, -valueB);
  });
  return ok({ ...a, min: [...a.min] as Vec3, resolution: [...a.resolution], values });
}

/** Grid Clip: clamp every value into [min, max]. */
export function gridClip(grid: GridValue, min: number, max: number): EditingResult<GridValue> {
  const issue = validateGrid(grid);
  if (issue) return fail(issue.code, issue.message);
  if (!Number.isFinite(min) || !Number.isFinite(max) || min > max)
    return fail('parameter-invalid', 'Clip bounds must be finite with min <= max.');
  return ok({
    ...grid,
    min: [...grid.min] as Vec3,
    resolution: [...grid.resolution],
    background: Math.max(min, Math.min(max, grid.background)),
    values: grid.values.map((value) => Math.max(min, Math.min(max, value))),
  });
}

/**
 * Grid Mean: `iterations` passes of 3×3×3 box blur. Out-of-grid
 * neighbours read as the background value, matching how a sparse
 * grid treats unallocated tiles.
 */
export function gridMean(grid: GridValue, iterations = 1): EditingResult<GridValue> {
  const issue = validateGrid(grid);
  if (issue) return fail(issue.code, issue.message);
  if (!Number.isInteger(iterations) || iterations < 0 || iterations > 64)
    return fail('parameter-invalid', 'Iterations must be an integer in 0..64.');
  const [rx, ry, rz] = grid.resolution;
  let values = [...grid.values];
  const sample = (source: number[], x: number, y: number, z: number): number =>
    x < 0 || y < 0 || z < 0 || x >= rx || y >= ry || z >= rz
      ? grid.background
      : (source[(z * ry + y) * rx + x] as number);
  for (let pass = 0; pass < iterations; pass++) {
    const next = new Array<number>(values.length);
    for (let z = 0; z < rz; z++)
      for (let y = 0; y < ry; y++)
        for (let x = 0; x < rx; x++) {
          let sum = 0;
          for (let dz = -1; dz <= 1; dz++)
            for (let dy = -1; dy <= 1; dy++)
              for (let dx = -1; dx <= 1; dx++) sum += sample(values, x + dx, y + dy, z + dz);
          next[(z * ry + y) * rx + x] = sum / 27;
        }
    values = next;
  }
  return ok({ ...grid, min: [...grid.min] as Vec3, resolution: [...grid.resolution], values });
}
