import type { CurveHandleType, CurveSplineType, Vec3 } from './scene-types';

export type CurvePreset = 'bezier' | 'circle' | 'nurbs' | 'poly';

export interface CurveSample {
  co: Vec3;
  tangent: Vec3;
  radius: number;
  tilt: number;
}

export interface CurveStatistics {
  splines: number;
  points: number;
  length: number;
  evaluatedVertices: number;
  evaluatedFaces: number;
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
export { applyCurveOperator } from './apply-curve-operator';
export { curveLength } from './curve-length';
export { curveStatistics } from './curve-statistics';
export { defaultCurve } from './default-curve';
export { evaluateCurveMesh } from './evaluate-curve-mesh';
export { sampleSpline } from './sample-spline';
