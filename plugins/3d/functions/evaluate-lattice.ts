import type { BlenderObject, LatticeInterpolation, Vec3 } from './scene-types';

export const MAX_LATTICE_POINTS = 32768;

export type Mat3 = [Vec3, Vec3, Vec3];

export interface LatticeDeformContext {
  /** The object whose mesh is being deformed. */
  object: BlenderObject;
  /** All scene objects (lattice lookup + constraint evaluation). */
  objects: BlenderObject[];
  /** Full document (geometry-nodes modifier evaluation, slice 27). */
  document?: import('./scene-types').BlenderSceneDocument;
}

export type LatticeOperator =
  | { type: 'movePoint'; pointIndex: number; co: Vec3 }
  | { type: 'setResolution'; axis: 'u' | 'v' | 'w'; count: number }
  | { type: 'setInterpolation'; axis: 'u' | 'v' | 'w'; interpolation: LatticeInterpolation }
  | { type: 'setUseOutside'; useOutside: boolean }
  | { type: 'resetPoints' }
  | { type: 'mirrorPoints'; axis: 'u' | 'v' | 'w' };

export const AXIS_KEY = {
  u: 'resolutionU',
  v: 'resolutionV',
  w: 'resolutionW',
} as const;

export const INTERPOLATION_KEY = {
  u: 'interpolationU',
  v: 'interpolationV',
  w: 'interpolationW',
} as const;

export interface LatticeStatistics {
  resolutionU: number;
  resolutionV: number;
  resolutionW: number;
  pointCount: number;
  interpolationU: LatticeInterpolation;
  interpolationV: LatticeInterpolation;
  interpolationW: LatticeInterpolation;
  useOutside: boolean;
  bounds: { min: Vec3; max: Vec3 };
  /** Largest distance any control point sits from its rest position. */
  maxDisplacement: number;
}
export { applyLatticeOperator } from './apply-lattice-operator';
export { defaultLattice } from './default-lattice';
export { evaluateLatticePoint } from './evaluate-lattice-point';
export { inverseTransformPoint } from './inverse-transform-point';
export { latticeAxisWeights } from './lattice-axis-weights';
export { latticeDeformMesh } from './lattice-deform-mesh';
export { latticePointIndex } from './lattice-point-index';
export { latticeStatistics } from './lattice-statistics';
export { transformPoint } from './transform-point';
