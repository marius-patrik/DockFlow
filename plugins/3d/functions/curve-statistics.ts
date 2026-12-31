import { curveLength } from './curve-length';
import type { CurveStatistics } from './evaluate-curve';
import { evaluateCurveMesh } from './evaluate-curve-mesh';
import type { BlenderCurve } from './scene-types';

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
