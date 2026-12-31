import { bsplineBasis } from './bspline-basis';
import { bsplineKnots } from './bspline-knots';
import type { CurveSample } from './evaluate-curve';
import { add } from './evaluate-curve-add';
import { handlesOf } from './evaluate-curve-handles-of';
import { normalize } from './evaluate-curve-normalize';
import { scale } from './evaluate-curve-scale';
import { sub } from './evaluate-curve-sub';
import type { BlenderCurvePoint, BlenderSpline, Vec3 } from './scene-types';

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
