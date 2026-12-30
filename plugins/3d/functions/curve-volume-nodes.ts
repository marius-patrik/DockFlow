/**
 * Geometry Nodes curve + volume nodes (Blender parity §9, PLAN row 66):
 * the pure node engine for curve primitives/operations and volume
 * grids — Bézier/quadratic/arc/spiral/star/line/circle primitives,
 * arc-length resample, trim, sample, spline length/parameter, set
 * radius/tilt, curve-to-points, offset-point-in-curve; and Cube
 * Volume, Points to Volume, Sample Grid (trilinear), Grid Info,
 * Set Grid Transform, Distribute Points in Volume.
 *
 * The node-graph evaluator supplies inputs; this module owns the
 * semantics: deterministic, capped, fail-closed with named issues —
 * degenerate input is refused by name, never silently coerced.
 * Wiring into the geometry-nodes catalogue/evaluator, Fill Curve,
 * Curve to Mesh/Grease Pencil, Mesh to Volume and Volume to Mesh
 * (threshold polygonisation already in evaluate-volume) remain.
 */
import { hash01 } from './geometry-nodes/part-01';
import type { Vec3 } from './scene-types';

export const MAX_CURVE_POINTS = 100_000;
export const MAX_GRID_CELLS = 262_144;
export const MAX_DISTRIBUTE_ATTEMPTS = 1_000_000;

export interface CurveVolumeIssue {
  code:
    | 'empty-curve'
    | 'non-finite-point'
    | 'attribute-length-mismatch'
    | 'negative-radius'
    | 'too-many-points'
    | 'resolution-out-of-range'
    | 'trim-range-invalid'
    | 'factor-out-of-range'
    | 'index-out-of-range'
    | 'grid-too-large'
    | 'voxel-size-invalid'
    | 'bounds-invalid'
    | 'scale-invalid'
    | 'count-out-of-range';
  message: string;
}

export type NodeResult<T> =
  { ok: true; issues: []; value: T } | { ok: false; issues: CurveVolumeIssue[]; value: undefined };

const ok = <T>(value: T): NodeResult<T> => ({ ok: true, issues: [], value });
const fail = <T>(code: CurveVolumeIssue['code'], message: string): NodeResult<T> => ({
  ok: false,
  issues: [{ code, message }],
  value: undefined,
});

/** Evaluated curve spline: sampled points with per-point radius/tilt. */
export interface CurveValue {
  points: Vec3[];
  radius: number[];
  tilt: number[];
  cyclic: boolean;
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => add(a, scale(sub(b, a), t));
const dist = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const finiteVec = (v: Vec3): boolean => v.every((c) => Number.isFinite(c));

export function validateCurve(curve: CurveValue): CurveVolumeIssue[] {
  const issues: CurveVolumeIssue[] = [];
  if (curve.points.length === 0)
    issues.push({ code: 'empty-curve', message: 'Curve has no points.' });
  if (curve.points.length > MAX_CURVE_POINTS)
    issues.push({
      code: 'too-many-points',
      message: `Curve has ${curve.points.length} points, cap is ${MAX_CURVE_POINTS}.`,
    });
  if (curve.radius.length !== curve.points.length || curve.tilt.length !== curve.points.length)
    issues.push({
      code: 'attribute-length-mismatch',
      message: 'Radius/tilt must carry one value per point.',
    });
  curve.points.forEach((point, index) => {
    if (!finiteVec(point))
      issues.push({ code: 'non-finite-point', message: `Point ${index} is not finite.` });
  });
  curve.radius.forEach((radius, index) => {
    if (!Number.isFinite(radius) || radius < 0)
      issues.push({ code: 'negative-radius', message: `Radius ${index} must be finite and >= 0.` });
  });
  return issues;
}

function makeCurve(points: Vec3[], cyclic = false): NodeResult<CurveValue> {
  if (points.length > MAX_CURVE_POINTS)
    return fail(
      'too-many-points',
      `Curve would have ${points.length} points, cap is ${MAX_CURVE_POINTS}.`,
    );
  if (points.some((point) => !finiteVec(point)))
    return fail('non-finite-point', 'Curve primitive produced a non-finite point.');
  return ok({
    points,
    radius: points.map(() => 1),
    tilt: points.map(() => 0),
    cyclic,
  });
}

function checkResolution(resolution: number): CurveVolumeIssue | undefined {
  return Number.isInteger(resolution) && resolution >= 1 && resolution <= MAX_CURVE_POINTS
    ? undefined
    : {
        code: 'resolution-out-of-range',
        message: `Resolution must be an integer in 1..${MAX_CURVE_POINTS}.`,
      };
}

/** Curve Line node: straight spline from start to end. */
export function curveLine(start: Vec3, end: Vec3): NodeResult<CurveValue> {
  if (!finiteVec(start) || !finiteVec(end))
    return fail('non-finite-point', 'Curve Line endpoints must be finite.');
  return makeCurve([[...start] as Vec3, [...end] as Vec3]);
}

/** Curve Circle node: cyclic circle in the XY plane (Blender default). */
export function curveCircle(radius: number, resolution: number): NodeResult<CurveValue> {
  const issue = checkResolution(resolution);
  if (issue) return fail(issue.code, issue.message);
  if (!Number.isFinite(radius) || radius < 0)
    return fail('negative-radius', 'Circle radius must be finite and >= 0.');
  const points = Array.from({ length: resolution }, (_, i) => {
    const angle = (i / resolution) * Math.PI * 2;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius, 0] as Vec3;
  });
  return makeCurve(points, true);
}

/** Bézier Segment node: cubic Bézier sampled at `resolution` segments. */
export function bezierSegment(
  start: Vec3,
  startHandle: Vec3,
  endHandle: Vec3,
  end: Vec3,
  resolution: number,
): NodeResult<CurveValue> {
  const issue = checkResolution(resolution);
  if (issue) return fail(issue.code, issue.message);
  if (![start, startHandle, endHandle, end].every(finiteVec))
    return fail('non-finite-point', 'Bézier Segment control points must be finite.');
  const points = Array.from({ length: resolution + 1 }, (_, i) => {
    const t = i / resolution;
    const u = 1 - t;
    return add(
      add(scale(start, u ** 3), scale(startHandle, 3 * u * u * t)),
      add(scale(endHandle, 3 * u * t * t), scale(end, t ** 3)),
    );
  });
  return makeCurve(points);
}

/** Quadratic Bézier node. */
export function quadraticBezier(
  start: Vec3,
  handle: Vec3,
  end: Vec3,
  resolution: number,
): NodeResult<CurveValue> {
  const issue = checkResolution(resolution);
  if (issue) return fail(issue.code, issue.message);
  if (![start, handle, end].every(finiteVec))
    return fail('non-finite-point', 'Quadratic Bézier control points must be finite.');
  const points = Array.from({ length: resolution + 1 }, (_, i) => {
    const t = i / resolution;
    const u = 1 - t;
    return add(add(scale(start, u * u), scale(handle, 2 * u * t)), scale(end, t * t));
  });
  return makeCurve(points);
}

/** Arc node: circular arc in the XY plane from startAngle over sweepAngle. */
export function curveArc(
  radius: number,
  startAngle: number,
  sweepAngle: number,
  resolution: number,
): NodeResult<CurveValue> {
  const issue = checkResolution(resolution);
  if (issue) return fail(issue.code, issue.message);
  if (!Number.isFinite(radius) || radius < 0)
    return fail('negative-radius', 'Arc radius must be finite and >= 0.');
  if (!Number.isFinite(startAngle) || !Number.isFinite(sweepAngle))
    return fail('factor-out-of-range', 'Arc angles must be finite.');
  const points = Array.from({ length: resolution + 1 }, (_, i) => {
    const angle = startAngle + (i / resolution) * sweepAngle;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius, 0] as Vec3;
  });
  return makeCurve(points);
}

/** Spiral node: radius grows startRadius→endRadius, height over rotations. */
export function curveSpiral(options: {
  startRadius: number;
  endRadius: number;
  height: number;
  rotations: number;
  resolution: number;
}): NodeResult<CurveValue> {
  const issue = checkResolution(options.resolution);
  if (issue) return fail(issue.code, issue.message);
  if (
    ![options.startRadius, options.endRadius, options.height, options.rotations].every(
      Number.isFinite,
    )
  )
    return fail('factor-out-of-range', 'Spiral parameters must be finite.');
  if (options.startRadius < 0 || options.endRadius < 0)
    return fail('negative-radius', 'Spiral radii must be >= 0.');
  const points = Array.from({ length: options.resolution + 1 }, (_, i) => {
    const t = i / options.resolution;
    const angle = t * options.rotations * Math.PI * 2;
    const radius = options.startRadius + (options.endRadius - options.startRadius) * t;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius, options.height * t] as Vec3;
  });
  return makeCurve(points);
}

/** Star node: cyclic alternating outer/inner points in the XY plane. */
export function curveStar(
  points: number,
  innerRadius: number,
  outerRadius: number,
): NodeResult<CurveValue> {
  if (!Number.isInteger(points) || points < 2 || points * 2 > MAX_CURVE_POINTS)
    return fail('count-out-of-range', 'Star points must be an integer >= 2.');
  if (![innerRadius, outerRadius].every((r) => Number.isFinite(r) && r >= 0))
    return fail('negative-radius', 'Star radii must be finite and >= 0.');
  const vertices = Array.from({ length: points * 2 }, (_, i) => {
    const angle = (i / (points * 2)) * Math.PI * 2;
    const radius = i % 2 === 0 ? outerRadius : innerRadius;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius, 0] as Vec3;
  });
  return makeCurve(vertices, true);
}

/** Segment lengths including the closing segment of a cyclic spline. */
function segmentLengths(curve: CurveValue): number[] {
  const lengths: number[] = [];
  const count = curve.cyclic ? curve.points.length : curve.points.length - 1;
  for (let i = 0; i < count; i++) {
    lengths.push(
      dist(curve.points[i] as Vec3, curve.points[(i + 1) % curve.points.length] as Vec3),
    );
  }
  return lengths;
}

/** Spline Length node. */
export function splineLength(curve: CurveValue): number {
  return segmentLengths(curve).reduce((sum, length) => sum + length, 0);
}

/** Spline Parameter node: normalised arc length at each point (0..1). */
export function splineParameter(curve: CurveValue): number[] {
  const lengths = segmentLengths(curve);
  const total = lengths.reduce((sum, length) => sum + length, 0);
  if (total <= 0) return curve.points.map(() => 0);
  const parameters = [0];
  let walked = 0;
  for (let i = 0; i < curve.points.length - 1; i++) {
    walked += lengths[i] as number;
    parameters.push(walked / total);
  }
  return parameters;
}

export interface CurveSample {
  position: Vec3;
  tangent: Vec3;
  radius: number;
  tilt: number;
  /** Arc length from the spline start to the sample. */
  length: number;
}

/** Sample Curve node: arc-length-parameterised sample at factor 0..1. */
export function sampleCurve(curve: CurveValue, factor: number): NodeResult<CurveSample> {
  const issues = validateCurve(curve);
  if (issues.length > 0) return { ok: false, issues, value: undefined };
  if (!Number.isFinite(factor) || factor < 0 || factor > 1)
    return fail('factor-out-of-range', 'Sample factor must be in 0..1.');
  const lengths = segmentLengths(curve);
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const target = factor * total;
  let walked = 0;
  for (let i = 0; i < lengths.length; i++) {
    const length = lengths[i] as number;
    if (walked + length >= target || i === lengths.length - 1) {
      const next = (i + 1) % curve.points.length;
      const t = length > 0 ? Math.min(1, Math.max(0, (target - walked) / length)) : 0;
      const delta = sub(curve.points[next] as Vec3, curve.points[i] as Vec3);
      const deltaLength = Math.hypot(delta[0], delta[1], delta[2]);
      return ok({
        position: lerp(curve.points[i] as Vec3, curve.points[next] as Vec3, t),
        tangent: deltaLength > 0 ? scale(delta, 1 / deltaLength) : [0, 0, 0],
        radius:
          (curve.radius[i] as number) +
          ((curve.radius[next] as number) - (curve.radius[i] as number)) * t,
        tilt:
          (curve.tilt[i] as number) +
          ((curve.tilt[next] as number) - (curve.tilt[i] as number)) * t,
        length: target,
      });
    }
    walked += length;
  }
  // Single-point curve: the point itself.
  return ok({
    position: [...(curve.points[0] as Vec3)] as Vec3,
    tangent: [0, 0, 0],
    radius: curve.radius[0] as number,
    tilt: curve.tilt[0] as number,
    length: 0,
  });
}

/**
 * Resample Curve node: uniform arc-length spacing, by point count or
 * by segment length. Cyclic splines resample around the loop without
 * duplicating the closing point.
 */
export function resampleCurve(
  curve: CurveValue,
  mode: { count: number } | { length: number },
): NodeResult<CurveValue> {
  const issues = validateCurve(curve);
  if (issues.length > 0) return { ok: false, issues, value: undefined };
  const total = splineLength(curve);
  let count: number;
  if ('count' in mode) {
    if (!Number.isInteger(mode.count) || mode.count < 1)
      return fail('count-out-of-range', 'Resample count must be an integer >= 1.');
    count = mode.count;
  } else {
    if (!Number.isFinite(mode.length) || mode.length <= 0)
      return fail('count-out-of-range', 'Resample length must be finite and > 0.');
    count = curve.cyclic
      ? Math.max(1, Math.round(total / mode.length))
      : Math.max(1, Math.floor(total / mode.length) + 1);
  }
  if (count > MAX_CURVE_POINTS)
    return fail(
      'too-many-points',
      `Resample would produce ${count} points, cap is ${MAX_CURVE_POINTS}.`,
    );
  const points: Vec3[] = [];
  const radius: number[] = [];
  const tilt: number[] = [];
  for (let i = 0; i < count; i++) {
    const factor = curve.cyclic ? i / count : count === 1 ? 0 : i / (count - 1);
    const sample = sampleCurve(curve, factor);
    if (!sample.ok) return sample;
    points.push(sample.value.position);
    radius.push(sample.value.radius);
    tilt.push(sample.value.tilt);
  }
  return ok({ points, radius, tilt, cyclic: curve.cyclic });
}

/** Trim Curve node: keep the factor range [start, end] of the spline. */
export function trimCurve(
  curve: CurveValue,
  startFactor: number,
  endFactor: number,
  resolution = 32,
): NodeResult<CurveValue> {
  const issues = validateCurve(curve);
  if (issues.length > 0) return { ok: false, issues, value: undefined };
  if (
    ![startFactor, endFactor].every((f) => Number.isFinite(f) && f >= 0 && f <= 1) ||
    startFactor >= endFactor
  )
    return fail('trim-range-invalid', 'Trim factors must satisfy 0 <= start < end <= 1.');
  const issue = checkResolution(resolution);
  if (issue) return fail(issue.code, issue.message);
  const points: Vec3[] = [];
  const radius: number[] = [];
  const tilt: number[] = [];
  for (let i = 0; i <= resolution; i++) {
    const sample = sampleCurve(curve, startFactor + (i / resolution) * (endFactor - startFactor));
    if (!sample.ok) return sample;
    points.push(sample.value.position);
    radius.push(sample.value.radius);
    tilt.push(sample.value.tilt);
  }
  return ok({ points, radius, tilt, cyclic: false });
}

/** Set Curve Radius / Tilt nodes: scalar or per-point values. */
export function setCurveRadius(
  curve: CurveValue,
  radius: number | readonly number[],
): NodeResult<CurveValue> {
  const values = typeof radius === 'number' ? curve.points.map(() => radius) : [...radius];
  const next = { ...curve, points: curve.points.map((p) => [...p] as Vec3), radius: values };
  const issues = validateCurve(next);
  return issues.length > 0 ? { ok: false, issues, value: undefined } : ok(next);
}

export function setCurveTilt(
  curve: CurveValue,
  tilt: number | readonly number[],
): NodeResult<CurveValue> {
  const values = typeof tilt === 'number' ? curve.points.map(() => tilt) : [...tilt];
  if (values.some((value) => !Number.isFinite(value)))
    return fail('factor-out-of-range', 'Tilt values must be finite.');
  const next = { ...curve, points: curve.points.map((p) => [...p] as Vec3), tilt: values };
  const issues = validateCurve(next);
  return issues.length > 0 ? { ok: false, issues, value: undefined } : ok(next);
}

/** Curve to Points node: evaluated points with radius as point radius. */
export function curveToPoints(curve: CurveValue): NodeResult<{ position: Vec3; radius: number }[]> {
  const issues = validateCurve(curve);
  if (issues.length > 0) return { ok: false, issues, value: undefined };
  return ok(
    curve.points.map((position, index) => ({
      position: [...position] as Vec3,
      radius: curve.radius[index] as number,
    })),
  );
}

/** Offset Point in Curve node: cyclic wraps, open refuses out of range. */
export function offsetPointInCurve(
  curve: CurveValue,
  index: number,
  offset: number,
): NodeResult<number> {
  if (!Number.isInteger(index) || !Number.isInteger(offset))
    return fail('index-out-of-range', 'Index and offset must be integers.');
  const count = curve.points.length;
  if (count === 0) return fail('empty-curve', 'Curve has no points.');
  const target = index + offset;
  if (curve.cyclic) return ok(((target % count) + count) % count);
  if (target < 0 || target >= count)
    return fail('index-out-of-range', `Offset point ${target} is outside 0..${count - 1}.`);
  return ok(target);
}

/** Dense float grid (one named volume grid) in world space. */
export interface VolumeGridValue {
  name: string;
  resolution: [number, number, number];
  /** World position of the grid's minimum corner. */
  min: Vec3;
  voxelSize: number;
  background: number;
  /** Row-major values: (z * resY + y) * resX + x, cell-centred. */
  values: number[];
}

const gridIndex = (grid: VolumeGridValue, x: number, y: number, z: number): number =>
  (z * grid.resolution[1] + y) * grid.resolution[0] + x;

function makeGrid(
  name: string,
  min: Vec3,
  max: Vec3,
  voxelSize: number,
  fill: (centre: Vec3) => number,
  background = 0,
): NodeResult<VolumeGridValue> {
  if (!finiteVec(min) || !finiteVec(max) || min.some((c, axis) => c >= (max[axis] as number)))
    return fail('bounds-invalid', 'Grid bounds must be finite with min < max on every axis.');
  if (!Number.isFinite(voxelSize) || voxelSize <= 0)
    return fail('voxel-size-invalid', 'Voxel size must be finite and > 0.');
  const resolution = min.map((c, axis) =>
    Math.max(1, Math.ceil(((max[axis] as number) - c) / voxelSize)),
  ) as [number, number, number];
  const cells = resolution[0] * resolution[1] * resolution[2];
  if (cells > MAX_GRID_CELLS)
    return fail('grid-too-large', `Grid would have ${cells} cells, cap is ${MAX_GRID_CELLS}.`);
  const values = new Array<number>(cells);
  for (let z = 0; z < resolution[2]; z++)
    for (let y = 0; y < resolution[1]; y++)
      for (let x = 0; x < resolution[0]; x++) {
        values[(z * resolution[1] + y) * resolution[0] + x] = fill([
          min[0] + (x + 0.5) * voxelSize,
          min[1] + (y + 0.5) * voxelSize,
          min[2] + (z + 0.5) * voxelSize,
        ]);
      }
  return ok({ name, resolution, min: [...min] as Vec3, voxelSize, background, values });
}

/** Cube Volume node: constant density inside the [min, max] box. */
export function cubeVolume(options: {
  min: Vec3;
  max: Vec3;
  density: number;
  voxelSize: number;
}): NodeResult<VolumeGridValue> {
  if (!Number.isFinite(options.density))
    return fail('factor-out-of-range', 'Cube Volume density must be finite.');
  return makeGrid('density', options.min, options.max, options.voxelSize, () => options.density);
}

/**
 * Points to Volume node: each point splats density with a smooth
 * (1 - d/radius)^2 falloff inside its radius; densities add.
 */
export function pointsToVolume(options: {
  points: readonly Vec3[];
  radius: number;
  voxelSize: number;
  density?: number;
}): NodeResult<VolumeGridValue> {
  if (options.points.length === 0 || options.points.some((point) => !finiteVec(point)))
    return fail('empty-curve', 'Points to Volume needs at least one finite point.');
  if (!Number.isFinite(options.radius) || options.radius <= 0)
    return fail('negative-radius', 'Point radius must be finite and > 0.');
  const density = options.density ?? 1;
  if (!Number.isFinite(density)) return fail('factor-out-of-range', 'Density must be finite.');
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const point of options.points)
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis] as number, (point[axis] as number) - options.radius);
      max[axis] = Math.max(max[axis] as number, (point[axis] as number) + options.radius);
    }
  return makeGrid('density', min, max, options.voxelSize, (centre) => {
    let sum = 0;
    for (const point of options.points) {
      const d = dist(centre, point);
      if (d < options.radius) sum += density * (1 - d / options.radius) ** 2;
    }
    return sum;
  });
}

/** Sample Grid node: trilinear sample; outside the grid is background. */
export function sampleGrid(grid: VolumeGridValue, position: Vec3): number {
  if (!finiteVec(position)) return grid.background;
  const local = position.map(
    (c, axis) => (c - (grid.min[axis] as number)) / grid.voxelSize - 0.5,
  ) as Vec3;
  if (local.some((c, axis) => c < -0.5 || c > (grid.resolution[axis] as number) - 0.5))
    return grid.background;
  const base = local.map((c, axis) =>
    Math.min(Math.max(Math.floor(c), 0), Math.max(0, (grid.resolution[axis] as number) - 2)),
  ) as [number, number, number];
  const frac = local.map((c, axis) => Math.min(1, Math.max(0, c - (base[axis] as number)))) as Vec3;
  const at = (dx: number, dy: number, dz: number): number => {
    const x = Math.min(base[0] + dx, grid.resolution[0] - 1);
    const y = Math.min(base[1] + dy, grid.resolution[1] - 1);
    const z = Math.min(base[2] + dz, grid.resolution[2] - 1);
    return grid.values[gridIndex(grid, x, y, z)] ?? grid.background;
  };
  const lerp1 = (a: number, b: number, t: number): number => a + (b - a) * t;
  return lerp1(
    lerp1(
      lerp1(at(0, 0, 0), at(1, 0, 0), frac[0]),
      lerp1(at(0, 1, 0), at(1, 1, 0), frac[0]),
      frac[1],
    ),
    lerp1(
      lerp1(at(0, 0, 1), at(1, 0, 1), frac[0]),
      lerp1(at(0, 1, 1), at(1, 1, 1), frac[0]),
      frac[1],
    ),
    frac[2],
  );
}

export interface GridInfo {
  name: string;
  resolution: [number, number, number];
  voxelSize: number;
  min: Vec3;
  max: Vec3;
  background: number;
  valueMin: number;
  valueMax: number;
  valueMean: number;
  /** Cells differing from background. */
  activeCells: number;
}

/** Grid Info node. */
export function gridInfo(grid: VolumeGridValue): GridInfo {
  let valueMin = Infinity;
  let valueMax = -Infinity;
  let sum = 0;
  let activeCells = 0;
  for (const value of grid.values) {
    valueMin = Math.min(valueMin, value);
    valueMax = Math.max(valueMax, value);
    sum += value;
    if (value !== grid.background) activeCells++;
  }
  return {
    name: grid.name,
    resolution: [...grid.resolution] as [number, number, number],
    voxelSize: grid.voxelSize,
    min: [...grid.min] as Vec3,
    max: grid.min.map((c, axis) => c + (grid.resolution[axis] as number) * grid.voxelSize) as Vec3,
    background: grid.background,
    valueMin: grid.values.length > 0 ? valueMin : grid.background,
    valueMax: grid.values.length > 0 ? valueMax : grid.background,
    valueMean: grid.values.length > 0 ? sum / grid.values.length : grid.background,
    activeCells,
  };
}

/** Set Grid Transform node: translate and uniformly scale the grid. */
export function setGridTransform(
  grid: VolumeGridValue,
  translation: Vec3,
  scaleFactor = 1,
): NodeResult<VolumeGridValue> {
  if (!finiteVec(translation)) return fail('bounds-invalid', 'Grid translation must be finite.');
  if (!Number.isFinite(scaleFactor) || scaleFactor <= 0)
    return fail('scale-invalid', 'Grid scale must be finite and > 0.');
  return ok({
    ...grid,
    min: add(scale(grid.min, scaleFactor), translation),
    voxelSize: grid.voxelSize * scaleFactor,
    values: [...grid.values],
  });
}

/**
 * Distribute Points in Volume node: seeded rejection sampling inside
 * the grid bounds, acceptance probability = clamped density, so
 * points concentrate where density is high. Deterministic per seed.
 */
export function distributePointsInVolume(
  grid: VolumeGridValue,
  options: { seed: number; count: number },
): NodeResult<{ position: Vec3; density: number }[]> {
  if (!Number.isInteger(options.count) || options.count < 0 || options.count > MAX_CURVE_POINTS)
    return fail('count-out-of-range', `Count must be an integer in 0..${MAX_CURVE_POINTS}.`);
  if (!Number.isFinite(options.seed)) return fail('factor-out-of-range', 'Seed must be finite.');
  const info = gridInfo(grid);
  const points: { position: Vec3; density: number }[] = [];
  const maxAttempts = Math.min(MAX_DISTRIBUTE_ATTEMPTS, Math.max(10_000, options.count * 10_000));
  for (let attempt = 0; attempt < maxAttempts && points.length < options.count; attempt++) {
    const position = info.min.map(
      (c, axis) => c + hash01(options.seed, attempt, axis) * ((info.max[axis] as number) - c),
    ) as Vec3;
    const density = sampleGrid(grid, position);
    if (hash01(options.seed, attempt, 3) < Math.min(1, Math.max(0, density)))
      points.push({ position, density });
  }
  return ok(points);
}
