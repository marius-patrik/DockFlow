import { defaultCurve } from './default-curve';
import type { CurveOperator } from './evaluate-curve';
import { add } from './evaluate-curve-add';
import { handlesOf } from './evaluate-curve-handles-of';
import { lerp } from './evaluate-curve-lerp';
import { point } from './evaluate-curve-point';
import { sub } from './evaluate-curve-sub';
import type { BlenderCurve, BlenderCurvePoint, BlenderSpline, Vec3 } from './scene-types';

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
