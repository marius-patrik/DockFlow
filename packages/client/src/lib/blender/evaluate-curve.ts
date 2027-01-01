import type {
  BlenderCurve,
  BlenderCurvePoint,
  BlenderMesh,
  BlenderSpline,
  CurveHandleType,
  CurveSplineType,
  Vec3,
} from './scene-types';

/** Curve evaluation (slice 7, .agents/requirements/blender-editor.md §5):
 * Bézier / NURBS / poly splines sampled with parallel-transport frames,
 * bevelled into a tube, extruded as a filled cyclic profile, or left
 * as a line. Pure and deterministic; the server is authoritative and
 * the viewport echoes the same evaluation. */

export type CurvePreset = 'bezier' | 'circle' | 'nurbs' | 'poly';

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const length = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
const normalize = (a: Vec3): Vec3 => {
  const len = length(a);
  return len > 1e-12 ? scale(a, 1 / len) : [0, 0, 0];
};
const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => add(a, scale(sub(b, a), t));

let curveIdCounter = 0;
function nextCurveId(prefix: string): string {
  curveIdCounter += 1;
  return `${prefix}-${curveIdCounter}-${Math.random().toString(36).slice(2, 8)}`;
}

function point(
  co: Vec3,
  handleType: CurveHandleType = 'auto',
  extra: Partial<BlenderCurvePoint> = {},
): BlenderCurvePoint {
  return { id: nextCurveId('point'), co, handleType, radius: 1, tilt: 0, weight: 1, ...extra };
}

function splineWithId(spline: BlenderSpline): BlenderSpline {
  return { id: nextCurveId('spline'), ...spline };
}

export function defaultCurve(preset: CurvePreset): BlenderCurve {
  const base: BlenderCurve = {
    splines: [],
    resolutionU: 12,
    bevelDepth: 0,
    bevelResolution: 4,
    extrudeDepth: 0,
    fillCaps: true,
    twistMethod: 'minimum',
  };
  switch (preset) {
    case 'bezier':
      base.splines = [
        splineWithId({
          type: 'bezier',
          cyclic: false,
          order: 4,
          useEndpoint: true,
          points: [point([-1, 0, 0]), point([1, 0, 0])],
        }),
      ];
      return base;
    case 'circle': {
      // Four auto-handle points on a unit circle in the XZ plane,
      // bevelled into a torus-like tube so the object has volume.
      const pts: Vec3[] = [
        [1, 0, 0],
        [0, 0, 1],
        [-1, 0, 0],
        [0, 0, -1],
      ];
      base.splines = [
        splineWithId({
          type: 'bezier',
          cyclic: true,
          order: 4,
          useEndpoint: true,
          points: pts.map((co) => point(co)),
        }),
      ];
      base.bevelDepth = 0.05;
      return base;
    }
    case 'nurbs':
      base.splines = [
        splineWithId({
          type: 'nurbs',
          cyclic: false,
          order: 4,
          useEndpoint: true,
          points: [
            point([-1.5, 0, 0]),
            point([-0.5, 0, 1]),
            point([0.5, 0, -1]),
            point([1.5, 0, 0]),
          ],
        }),
      ];
      return base;
    case 'poly':
      base.splines = [
        splineWithId({
          type: 'poly',
          cyclic: false,
          order: 2,
          useEndpoint: true,
          points: [
            point([-1, 0, 0], 'vector'),
            point([0, 0, 1], 'vector'),
            point([1, 0, 0], 'vector'),
          ],
        }),
      ];
      return base;
  }
}

/** Effective Bézier handles for a point: stored handles for
 * free/aligned, toward neighbours for vector, Catmull-Rom-style
 * auto handles (one third of the neighbour span) for auto. */
function handlesOf(spline: BlenderSpline, index: number): { left: Vec3; right: Vec3 } {
  const points = spline.points;
  const current = points[index] as BlenderCurvePoint;
  const prev = points[(index - 1 + points.length) % points.length] as BlenderCurvePoint;
  const next = points[(index + 1) % points.length] as BlenderCurvePoint;
  const hasPrev = spline.cyclic || index > 0;
  const hasNext = spline.cyclic || index < points.length - 1;
  switch (current.handleType) {
    case 'vector':
      return {
        left: hasPrev ? lerp(current.co, prev.co, 1 / 3) : current.co,
        right: hasNext ? lerp(current.co, next.co, 1 / 3) : current.co,
      };
    case 'free':
    case 'aligned':
      return {
        left: current.handleLeft ?? current.co,
        right: current.handleRight ?? current.co,
      };
    case 'auto': {
      const span = sub(hasNext ? next.co : current.co, hasPrev ? prev.co : current.co);
      const offset = scale(span, 1 / 6);
      return { left: sub(current.co, offset), right: add(current.co, offset) };
    }
  }
}

export interface CurveSample {
  co: Vec3;
  tangent: Vec3;
  radius: number;
  tilt: number;
}

function bezierSamples(spline: BlenderSpline, resolutionU: number): CurveSample[] {
  const points = spline.points;
  const segmentCount = spline.cyclic ? points.length : points.length - 1;
  const samples: CurveSample[] = [];
  for (let segment = 0; segment < segmentCount; segment++) {
    const a = points[segment % points.length] as BlenderCurvePoint;
    const b = points[(segment + 1) % points.length] as BlenderCurvePoint;
    const p0 = a.co;
    const p1 = handlesOf(spline, segment % points.length).right;
    const p2 = handlesOf(spline, (segment + 1) % points.length).left;
    const p3 = b.co;
    const steps = Math.max(1, resolutionU);
    for (let step = 0; step < steps; step++) {
      const t = step / steps;
      const u = 1 - t;
      const co = add(
        add(scale(p0, u ** 3), scale(p1, 3 * u * u * t)),
        add(scale(p2, 3 * u * t * t), scale(p3, t ** 3)),
      );
      const tangent = add(
        add(scale(sub(p1, p0), 3 * u * u), scale(sub(p2, p1), 6 * u * t)),
        scale(sub(p3, p2), 3 * t * t),
      );
      samples.push({
        co,
        tangent: normalize(tangent),
        radius: a.radius + (b.radius - a.radius) * t,
        tilt: a.tilt + (b.tilt - a.tilt) * t,
      });
    }
  }
  if (!spline.cyclic && points.length > 0) {
    const last = points[points.length - 1] as BlenderCurvePoint;
    const prev = samples[samples.length - 1];
    samples.push({
      co: last.co,
      tangent: prev?.tangent ?? [1, 0, 0],
      radius: last.radius,
      tilt: last.tilt,
    });
  }
  return samples;
}

function polySamples(spline: BlenderSpline): CurveSample[] {
  const points = spline.points;
  const segmentCount = spline.cyclic ? points.length : points.length - 1;
  const samples: CurveSample[] = [];
  for (let segment = 0; segment < segmentCount; segment++) {
    const a = points[segment % points.length] as BlenderCurvePoint;
    const b = points[(segment + 1) % points.length] as BlenderCurvePoint;
    samples.push({
      co: a.co,
      tangent: normalize(sub(b.co, a.co)),
      radius: a.radius,
      tilt: a.tilt,
    });
  }
  if (!spline.cyclic && points.length > 0) {
    const last = points[points.length - 1] as BlenderCurvePoint;
    const prev = samples[samples.length - 1];
    samples.push({
      co: last.co,
      tangent: prev?.tangent ?? [1, 0, 0],
      radius: last.radius,
      tilt: last.tilt,
    });
  }
  return samples;
}

/** Knot vector for a B-spline direction: clamped for endpoint
 * interpolation, uniform otherwise (cyclic wraps control points and
 * uses uniform knots). Shared by curves and surfaces. */
export function bsplineKnots(
  controlCount: number,
  degree: number,
  cyclic: boolean,
  useEndpoint: boolean,
): number[] {
  const knots: number[] = [];
  if (useEndpoint && !cyclic) {
    for (let i = 0; i <= degree; i++) knots.push(0);
    const inner = controlCount - degree - 1;
    for (let i = 1; i <= inner; i++) knots.push(i / (inner + 1));
    for (let i = 0; i <= degree; i++) knots.push(1);
  } else {
    for (let i = 0; i < controlCount + degree + 1; i++) knots.push(i / (controlCount + degree));
  }
  return knots;
}

/** Cox–de Boor basis for one parameter value. */
export function bsplineBasis(knots: number[], degree: number, count: number, u: number): number[] {
  let basis = new Array<number>(count).fill(0);
  // Degree 0: the span containing u (last span owns the right end).
  let span = count - 1;
  for (let i = 0; i < count; i++) {
    if (u >= (knots[i] as number) && u < (knots[i + 1] as number)) {
      span = i;
      break;
    }
  }
  basis[span] = 1;
  for (let d = 1; d <= degree; d++) {
    const next = new Array<number>(count).fill(0);
    for (let i = 0; i < count; i++) {
      const leftDenominator = (knots[i + d] as number) - (knots[i] as number);
      const rightDenominator = (knots[i + d + 1] as number) - (knots[i + 1] as number);
      let value = 0;
      if (leftDenominator > 1e-12)
        value += ((u - (knots[i] as number)) / leftDenominator) * (basis[i] as number);
      if (rightDenominator > 1e-12 && i + 1 < count) {
        value += (((knots[i + d + 1] as number) - u) / rightDenominator) * (basis[i + 1] as number);
      }
      next[i] = value;
    }
    basis = next;
  }
  return basis;
}

function nurbsSamples(spline: BlenderSpline, resolutionU: number): CurveSample[] {
  const points = spline.points;
  const degree = Math.max(1, Math.min(spline.order - 1, points.length - 1));
  const count = points.length;
  // Knot vector: clamped for endpoint interpolation, uniform otherwise;
  // cyclic wraps control points and uses uniform knots.
  const control = spline.cyclic ? [...points, ...points.slice(0, degree)] : points;
  const controlCount = control.length;
  const knots = bsplineKnots(controlCount, degree, spline.cyclic, spline.useEndpoint);
  const uStart = knots[degree] as number;
  const uEnd = knots[controlCount] as number;
  const segmentCount = spline.cyclic ? count : count - 1;
  const steps = Math.max(2, segmentCount * Math.max(1, resolutionU));
  const samples: CurveSample[] = [];
  const evaluate = (u: number): { co: Vec3; radius: number; tilt: number } => {
    const basis = bsplineBasis(knots, degree, controlCount, Math.min(u, uEnd - 1e-9));
    let co: Vec3 = [0, 0, 0];
    let weightSum = 0;
    let radius = 0;
    let tilt = 0;
    control.forEach((cp, i) => {
      const w = (basis[i] as number) * Math.max(cp.weight, 1e-6);
      co = add(co, scale(cp.co, w));
      weightSum += w;
      radius += w * cp.radius;
      tilt += w * cp.tilt;
    });
    if (weightSum <= 1e-12) return { co: (control[0] as BlenderCurvePoint).co, radius: 1, tilt: 0 };
    return { co: scale(co, 1 / weightSum), radius: radius / weightSum, tilt: tilt / weightSum };
  };
  for (let step = 0; step < steps; step++) {
    const u = uStart + ((uEnd - uStart) * step) / steps;
    const here = evaluate(u);
    const ahead = evaluate(Math.min(u + (uEnd - uStart) / steps, uEnd));
    samples.push({ ...here, tangent: normalize(sub(ahead.co, here.co)) });
  }
  if (!spline.cyclic) {
    const end = evaluate(uEnd);
    const prev = samples[samples.length - 1];
    samples.push({ ...end, tangent: prev?.tangent ?? [1, 0, 0] });
  }
  return samples;
}

export function sampleSpline(spline: BlenderSpline, resolutionU: number): CurveSample[] {
  if (spline.points.length < 2) return [];
  switch (spline.type) {
    case 'bezier':
      return bezierSamples(spline, resolutionU);
    case 'nurbs':
      return nurbsSamples(spline, resolutionU);
    case 'poly':
      return polySamples(spline);
  }
}

export function curveLength(curve: BlenderCurve): number {
  let total = 0;
  for (const spline of curve.splines) {
    const samples = sampleSpline(spline, curve.resolutionU);
    for (let i = 1; i < samples.length; i++) {
      total += length(sub((samples[i] as CurveSample).co, (samples[i - 1] as CurveSample).co));
    }
    if (spline.cyclic && samples.length > 1) {
      total += length(
        sub((samples[0] as CurveSample).co, (samples[samples.length - 1] as CurveSample).co),
      );
    }
  }
  return total;
}

/** Parallel-transport frames (minimum twist) or Z-up frames, each
 * rotated by the sample tilt around the tangent. */
function framesFor(
  samples: CurveSample[],
  twistMethod: BlenderCurve['twistMethod'],
  cyclic: boolean,
) {
  const frames: Array<{ normal: Vec3; binormal: Vec3 }> = [];
  let normal: Vec3 = [0, 1, 0];
  const firstTangent = samples[0]?.tangent ?? [1, 0, 0];
  if (Math.abs(dot(normal, firstTangent)) > 0.9) normal = [0, 0, 1];
  normal = normalize(sub(normal, scale(firstTangent, dot(normal, firstTangent))));
  let previousTangent = firstTangent;
  for (const sample of samples) {
    const tangent = length(sample.tangent) > 1e-9 ? sample.tangent : previousTangent;
    if (twistMethod === 'zUp') {
      const up: Vec3 = Math.abs(tangent[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0];
      normal = normalize(sub(up, scale(tangent, dot(up, tangent))));
    } else {
      // Rotate the previous normal by the tangent change (parallel transport).
      const axis = cross(previousTangent, tangent);
      const axisLength = length(axis);
      if (axisLength > 1e-9) {
        const angle = Math.asin(Math.min(1, axisLength));
        const k = scale(axis, 1 / axisLength);
        normal = normalize(
          add(
            add(scale(normal, Math.cos(angle)), scale(cross(k, normal), Math.sin(angle))),
            scale(k, dot(k, normal) * (1 - Math.cos(angle))),
          ),
        );
      }
      normal = normalize(sub(normal, scale(tangent, dot(normal, tangent))));
      if (length(normal) < 1e-9) normal = normalize(cross(tangent, [0, 1, 0]));
    }
    let binormal = normalize(cross(tangent, normal));
    let tiltedNormal = normal;
    if (sample.tilt !== 0) {
      const cos = Math.cos(sample.tilt);
      const sin = Math.sin(sample.tilt);
      tiltedNormal = add(scale(normal, cos), scale(binormal, sin));
      binormal = add(scale(binormal, cos), scale(normal, -sin));
    }
    frames.push({ normal: tiltedNormal, binormal });
    previousTangent = tangent;
  }
  void cyclic;
  return frames;
}

function tubeMesh(curve: BlenderCurve): BlenderMesh {
  const vertices: Vec3[] = [];
  const faces: number[][] = [];
  const ringSegments = 4 * (Math.max(0, Math.min(32, curve.bevelResolution)) + 1);
  for (const spline of curve.splines) {
    const samples = sampleSpline(spline, curve.resolutionU);
    if (samples.length < 2) continue;
    const frames = framesFor(samples, curve.twistMethod, spline.cyclic);
    const base = vertices.length;
    samples.forEach((sample, i) => {
      const frame = frames[i] as { normal: Vec3; binormal: Vec3 };
      const radius = curve.bevelDepth * Math.max(0, sample.radius);
      for (let j = 0; j < ringSegments; j++) {
        const angle = (j / ringSegments) * Math.PI * 2;
        const offset = add(
          scale(frame.normal, Math.cos(angle) * radius),
          scale(frame.binormal, Math.sin(angle) * radius),
        );
        vertices.push(add(sample.co, offset));
      }
    });
    const ringCount = samples.length;
    const spans = spline.cyclic ? ringCount : ringCount - 1;
    for (let i = 0; i < spans; i++) {
      const a = base + i * ringSegments;
      const b = base + ((i + 1) % ringCount) * ringSegments;
      for (let j = 0; j < ringSegments; j++) {
        const jNext = (j + 1) % ringSegments;
        faces.push([a + j, a + jNext, b + jNext, b + j]);
      }
    }
    if (!spline.cyclic && curve.fillCaps) {
      const startCenter = vertices.length;
      vertices.push((samples[0] as CurveSample).co);
      const endCenter = vertices.length;
      vertices.push((samples[samples.length - 1] as CurveSample).co);
      const lastRing = base + (ringCount - 1) * ringSegments;
      for (let j = 0; j < ringSegments; j++) {
        const jNext = (j + 1) % ringSegments;
        faces.push([startCenter, base + jNext, base + j]);
        faces.push([endCenter, lastRing + j, lastRing + jNext]);
      }
    }
  }
  return { vertices, faces, shadeSmooth: true };
}

/** Ear-clipping triangulation of a simple polygon projected on its
 * dominant plane; returns index triples into the polygon. */
function triangulatePolygon(polygon: Vec3[]): Array<[number, number, number]> {
  if (polygon.length < 3) return [];
  // Newell normal picks the projection plane.
  let normal: Vec3 = [0, 0, 0];
  polygon.forEach((p, i) => {
    const q = polygon[(i + 1) % polygon.length] as Vec3;
    normal = [
      normal[0] + (p[1] - q[1]) * (p[2] + q[2]),
      normal[1] + (p[2] - q[2]) * (p[0] + q[0]),
      normal[2] + (p[0] - q[0]) * (p[1] + q[1]),
    ];
  });
  const drop = normal.map(Math.abs).indexOf(Math.max(...normal.map(Math.abs)));
  const axes = [0, 1, 2].filter((axis) => axis !== drop) as [number, number];
  const flat = polygon.map((p) => [p[axes[0]] as number, p[axes[1]] as number] as [number, number]);
  const signedArea = flat.reduce((sum, p, i) => {
    const q = flat[(i + 1) % flat.length] as [number, number];
    return sum + p[0] * q[1] - q[0] * p[1];
  }, 0);
  const order = flat.map((_, i) => i);
  if (signedArea < 0) order.reverse();
  const cross2 = (a: [number, number], b: [number, number], c: [number, number]) =>
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const inside = (
    p: [number, number],
    a: [number, number],
    b: [number, number],
    c: [number, number],
  ) => cross2(a, b, p) >= -1e-12 && cross2(b, c, p) >= -1e-12 && cross2(c, a, p) >= -1e-12;
  const triangles: Array<[number, number, number]> = [];
  let guard = order.length * order.length + 10;
  while (order.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let i = 0; i < order.length; i++) {
      const prev = order[(i - 1 + order.length) % order.length] as number;
      const current = order[i] as number;
      const next = order[(i + 1) % order.length] as number;
      const a = flat[prev] as [number, number];
      const b = flat[current] as [number, number];
      const c = flat[next] as [number, number];
      if (cross2(a, b, c) <= 1e-12) continue;
      const blocked = order.some(
        (index) =>
          index !== prev &&
          index !== current &&
          index !== next &&
          inside(flat[index] as [number, number], a, b, c),
      );
      if (blocked) continue;
      triangles.push([prev, current, next]);
      order.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) break;
  }
  if (order.length === 3) {
    triangles.push([order[0] as number, order[1] as number, order[2] as number]);
  }
  // Restore original winding when the polygon was reversed.
  if (signedArea < 0) {
    return triangles.map(([a, b, c]) => [a, c, b] as [number, number, number]);
  }
  return triangles;
}

function extrudedMesh(curve: BlenderCurve): BlenderMesh {
  const vertices: Vec3[] = [];
  const faces: number[][] = [];
  for (const spline of curve.splines) {
    if (!spline.cyclic) continue;
    const samples = sampleSpline(spline, curve.resolutionU);
    if (samples.length < 3) continue;
    const polygon = samples.map((sample) => sample.co);
    const base = vertices.length;
    const half = curve.extrudeDepth / 2;
    for (const p of polygon) vertices.push([p[0], p[1] - half, p[2]]);
    for (const p of polygon) vertices.push([p[0], p[1] + half, p[2]]);
    const count = polygon.length;
    for (let i = 0; i < count; i++) {
      const next = (i + 1) % count;
      faces.push([base + i, base + next, base + count + next, base + count + i]);
    }
    for (const [a, b, c] of triangulatePolygon(polygon)) {
      faces.push([base + a, base + c, base + b]);
      faces.push([base + count + a, base + count + b, base + count + c]);
    }
  }
  return { vertices, faces };
}

/** Evaluated mesh for a curve: tube when bevelled, extruded profile
 * when extrude depth is set on cyclic splines, otherwise null (the
 * curve displays as a line). */
export function evaluateCurveMesh(curve: BlenderCurve): BlenderMesh | null {
  if (curve.bevelDepth > 0) {
    const mesh = tubeMesh(curve);
    return mesh.faces.length > 0 ? mesh : null;
  }
  if (curve.extrudeDepth > 0) {
    const mesh = extrudedMesh(curve);
    return mesh.faces.length > 0 ? mesh : null;
  }
  return null;
}

export interface CurveStatistics {
  splines: number;
  points: number;
  length: number;
  evaluatedVertices: number;
  evaluatedFaces: number;
}

export function curveStatistics(curve: BlenderCurve): CurveStatistics {
  const mesh = evaluateCurveMesh(curve);
  return {
    splines: curve.splines.length,
    points: curve.splines.reduce((sum, spline) => sum + spline.points.length, 0),
    length: curveLength(curve),
    evaluatedVertices: mesh?.vertices.length ?? 0,
    evaluatedFaces: mesh?.faces.length ?? 0,
  };
}

export type CurveOperator =
  | { type: 'subdivide'; splineIndex: number }
  | { type: 'switchDirection'; splineIndex: number }
  | { type: 'toggleCyclic'; splineIndex: number }
  | { type: 'extrudePoint'; splineIndex: number; offset: Vec3 }
  | { type: 'deletePoint'; splineIndex: number; pointIndex: number }
  | { type: 'setHandleType'; splineIndex: number; pointIndex: number; handleType: CurveHandleType }
  | { type: 'convertSplineType'; splineIndex: number; splineType: CurveSplineType }
  | { type: 'setPointRadius'; splineIndex: number; pointIndex: number; radius: number }
  | { type: 'setPointTilt'; splineIndex: number; pointIndex: number; tilt: number }
  | { type: 'movePoint'; splineIndex: number; pointIndex: number; co: Vec3 }
  | { type: 'addSpline'; splineType: CurveSplineType }
  | { type: 'deleteSpline'; splineIndex: number };

function splineAt(curve: BlenderCurve, index: number): BlenderSpline {
  const spline = curve.splines[index];
  if (!spline) throw new Error(`Spline ${index} does not exist`);
  return spline;
}

function pointAt(spline: BlenderSpline, index: number): BlenderCurvePoint {
  const found = spline.points[index];
  if (!found) throw new Error(`Point ${index} does not exist`);
  return found;
}

/** Curve edit operators (server-side mutation path, auto-MCP). */
export function applyCurveOperator(curve: BlenderCurve, operator: CurveOperator): BlenderCurve {
  const next: BlenderCurve = structuredClone(curve);
  switch (operator.type) {
    case 'subdivide': {
      const spline = splineAt(next, operator.splineIndex);
      const points = spline.points;
      const segmentCount = spline.cyclic ? points.length : points.length - 1;
      const subdivided: BlenderCurvePoint[] = [];
      // Handles are read before any point is rewritten to free handles.
      const originalHandles = points.map((_, i) => handlesOf(spline, i));
      for (let segment = 0; segment < segmentCount; segment++) {
        const a = points[segment % points.length] as BlenderCurvePoint;
        const b = points[(segment + 1) % points.length] as BlenderCurvePoint;
        subdivided.push(a);
        if (spline.type === 'bezier') {
          // de Casteljau split at t=0.5 keeps the shape exact.
          const p0 = a.co;
          const p1 = (originalHandles[segment % points.length] as { right: Vec3 }).right;
          const p2 = (originalHandles[(segment + 1) % points.length] as { left: Vec3 }).left;
          const p3 = b.co;
          const q0 = lerp(p0, p1, 0.5);
          const q1 = lerp(p1, p2, 0.5);
          const q2 = lerp(p2, p3, 0.5);
          const r0 = lerp(q0, q1, 0.5);
          const r1 = lerp(q1, q2, 0.5);
          const mid = lerp(r0, r1, 0.5);
          a.handleType = 'free';
          a.handleRight = q0;
          b.handleType = 'free';
          b.handleLeft = q2;
          subdivided.push(
            point(mid, 'free', {
              handleLeft: r0,
              handleRight: r1,
              radius: (a.radius + b.radius) / 2,
              tilt: (a.tilt + b.tilt) / 2,
            }),
          );
        } else {
          subdivided.push(
            point(lerp(a.co, b.co, 0.5), a.handleType, {
              radius: (a.radius + b.radius) / 2,
              tilt: (a.tilt + b.tilt) / 2,
              weight: (a.weight + b.weight) / 2,
            }),
          );
        }
      }
      if (!spline.cyclic) subdivided.push(points[points.length - 1] as BlenderCurvePoint);
      spline.points = subdivided;
      return next;
    }
    case 'switchDirection': {
      const spline = splineAt(next, operator.splineIndex);
      spline.points.reverse();
      for (const cp of spline.points) {
        const left = cp.handleLeft;
        cp.handleLeft = cp.handleRight;
        cp.handleRight = left;
      }
      return next;
    }
    case 'toggleCyclic': {
      const spline = splineAt(next, operator.splineIndex);
      spline.cyclic = !spline.cyclic;
      return next;
    }
    case 'extrudePoint': {
      const spline = splineAt(next, operator.splineIndex);
      if (spline.cyclic) throw new Error('Cannot extrude a cyclic spline; open it first');
      const last = spline.points[spline.points.length - 1] as BlenderCurvePoint;
      spline.points.push(
        point(add(last.co, operator.offset), last.handleType, {
          radius: last.radius,
          tilt: last.tilt,
          weight: last.weight,
        }),
      );
      return next;
    }
    case 'deletePoint': {
      const spline = splineAt(next, operator.splineIndex);
      pointAt(spline, operator.pointIndex);
      if (spline.points.length <= 2) throw new Error('A spline needs at least two points');
      spline.points.splice(operator.pointIndex, 1);
      return next;
    }
    case 'setHandleType': {
      const spline = splineAt(next, operator.splineIndex);
      const cp = pointAt(spline, operator.pointIndex);
      if (operator.handleType === 'free' || operator.handleType === 'aligned') {
        const handles = handlesOf(spline, operator.pointIndex);
        cp.handleLeft = handles.left;
        cp.handleRight = handles.right;
      }
      cp.handleType = operator.handleType;
      return next;
    }
    case 'convertSplineType': {
      const spline = splineAt(next, operator.splineIndex);
      spline.type = operator.splineType;
      if (operator.splineType === 'nurbs') spline.order = Math.min(4, spline.points.length);
      if (operator.splineType === 'poly') {
        for (const cp of spline.points) cp.handleType = 'vector';
      }
      return next;
    }
    case 'setPointRadius': {
      const cp = pointAt(splineAt(next, operator.splineIndex), operator.pointIndex);
      cp.radius = Math.max(0, operator.radius);
      return next;
    }
    case 'setPointTilt': {
      const cp = pointAt(splineAt(next, operator.splineIndex), operator.pointIndex);
      cp.tilt = operator.tilt;
      return next;
    }
    case 'movePoint': {
      const cp = pointAt(splineAt(next, operator.splineIndex), operator.pointIndex);
      const delta = sub(operator.co, cp.co);
      cp.co = operator.co;
      if (cp.handleLeft) cp.handleLeft = add(cp.handleLeft, delta);
      if (cp.handleRight) cp.handleRight = add(cp.handleRight, delta);
      return next;
    }
    case 'addSpline': {
      const preset = defaultCurve(
        operator.splineType === 'bezier' ? 'bezier' : operator.splineType,
      );
      const spline = preset.splines[0] as BlenderSpline;
      for (const cp of spline.points) cp.co = [cp.co[0], cp.co[1] + 0.5, cp.co[2]];
      next.splines.push(spline);
      return next;
    }
    case 'deleteSpline': {
      splineAt(next, operator.splineIndex);
      if (next.splines.length <= 1) throw new Error('A curve needs at least one spline');
      next.splines.splice(operator.splineIndex, 1);
      return next;
    }
  }
}
