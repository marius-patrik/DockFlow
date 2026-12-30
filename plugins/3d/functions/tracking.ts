import type { BlenderMotionModel } from './scene-types';

export const TRACKING_CATALOGUE = {
  motionModels: [
    'translation',
    'translationRotation',
    'translationScale',
    'affine',
    'perspective',
  ] as BlenderMotionModel[],
  matching: ['sad', 'ncc'] as const,
  channels: ['rgb', 'grayscale'] as const,
  maskBlends: ['merge', 'add', 'subtract', 'multiply'] as const,
  operators: [
    'addTrack',
    'deleteTrack',
    'addMarker',
    'clearTrackPath',
    'copyTrack',
    'joinTracks',
    'averageTracks',
    'filterTracks',
    'refineTrack',
    'solveCamera',
    'setupScene',
    'addMask',
    'addMaskLayer',
    'addMaskPoint',
    'exportTracking',
  ] as const,
};

export type Point = { x: number; y: number };

export interface MotionFit {
  model: BlenderMotionModel;
  /** Row-major 3×3 transform mapping source → destination. */
  matrix: number[];
  meanError: number;
  maxError: number;
}

export interface Distortion {
  k1: number;
  k2: number;
  k3: number;
  p1: number;
  p2: number;
}

export interface SolveReadout {
  trackCount: number;
  markerCount: number;
  meanError: number;
  maxError: number;
  coverage: number;
  keyframeSpan: number;
  warnings: string[];
}

export interface StabilizationTransform {
  dx: number;
  dy: number;
  rotation: number;
  scale: number;
  autoscaleFactor: number;
}
export { distortPoint } from './distort-point';
export { exportTracking } from './export-tracking';
export { fitMotion } from './fit-motion';
export { importTracking } from './import-tracking';
export { maskCoverage } from './mask-coverage';
export { maskValueAt } from './mask-value-at';
export { normalizeTracking } from './normalize-tracking';
export { patchNcc } from './patch-ncc';
export { patchSad } from './patch-sad';
export { searchPattern } from './search-pattern';
export { solveReadout } from './solve-readout';
export { stabilizationAt } from './stabilization-at';
export { undistortPoint } from './undistort-point';
