import type { Vec3 } from './scene-types';

export type SurfacePreset = 'patch' | 'cylinder' | 'sphere' | 'torus';

export interface Direction {
  degree: number;
  knots: number[];
  start: number;
  end: number;
  /** Control indices (wrapped when cyclic) in evaluation order. */
  control: number[];
  segments: number;
}

export interface SurfaceStatistics {
  pointsU: number;
  pointsV: number;
  controlPoints: number;
  vertices: number;
  faces: number;
  area: number;
  bounds: { min: Vec3; max: Vec3 };
  closedU: boolean;
  closedV: boolean;
}

export type SurfaceOperator =
  | { type: 'movePoint'; pointIndex: number; co: Vec3 }
  | { type: 'setWeight'; pointIndex: number; weight: number }
  | { type: 'switchDirection'; axis: 'u' | 'v' | 'both' }
  | { type: 'toggleCyclic'; axis: 'u' | 'v' }
  | { type: 'extrude'; axis: 'u' | 'v' }
  | { type: 'subdivide'; axis: 'u' | 'v' }
  | { type: 'deleteRow'; axis: 'u' | 'v'; index: number };
export { applySurfaceOperator } from './apply-surface-operator';
export { defaultSurface } from './default-surface';
export { evaluateSurfaceMesh } from './evaluate-surface-mesh';
export { evaluateSurfacePoint } from './evaluate-surface-point';
export { surfaceStatistics } from './surface-statistics';
