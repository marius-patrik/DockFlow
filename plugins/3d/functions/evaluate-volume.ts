import type { Vec3, VolumeGridType } from './scene-types';

export const MAX_VOLUME_CELLS = 262_144;

export const MAX_VOLUME_GRIDS = 16;

export type VolumePreset = 'smoke' | 'fog' | 'cloud' | 'empty';

export interface VolumeStatistics {
  resolution: [number, number, number];
  cellCount: number;
  grids: Array<{ name: string; type: VolumeGridType; min: number; max: number; mean: number }>;
  /** Voxels at/above the threshold (after clipping). */
  activeVoxels: number;
  /** Sum of clipped density x voxel volume (mass proxy). */
  totalDensity: number;
  maxDensity: number;
  meanDensity: number;
  /** Density-weighted centroid of active voxels, or null. */
  centroid: Vec3 | null;
  /** Bounds of active voxels in world units, or null. */
  bounds: { min: Vec3; max: Vec3 } | null;
  voxelSize: Vec3;
}

export const FACE_CORNERS: Array<{ offset: Vec3; corners: Vec3[] }> = [
  // +X, -X, +Y, -Y, +Z, -Z exposed faces of a unit voxel centred at 0,
  // wound outward.
  {
    offset: [1, 0, 0],
    corners: [
      [0.5, -0.5, 0.5],
      [0.5, -0.5, -0.5],
      [0.5, 0.5, -0.5],
      [0.5, 0.5, 0.5],
    ],
  },
  {
    offset: [-1, 0, 0],
    corners: [
      [-0.5, -0.5, -0.5],
      [-0.5, -0.5, 0.5],
      [-0.5, 0.5, 0.5],
      [-0.5, 0.5, -0.5],
    ],
  },
  {
    offset: [0, 1, 0],
    corners: [
      [-0.5, 0.5, 0.5],
      [0.5, 0.5, 0.5],
      [0.5, 0.5, -0.5],
      [-0.5, 0.5, -0.5],
    ],
  },
  {
    offset: [0, -1, 0],
    corners: [
      [-0.5, -0.5, -0.5],
      [0.5, -0.5, -0.5],
      [0.5, -0.5, 0.5],
      [-0.5, -0.5, 0.5],
    ],
  },
  {
    offset: [0, 0, 1],
    corners: [
      [-0.5, -0.5, 0.5],
      [0.5, -0.5, 0.5],
      [0.5, 0.5, 0.5],
      [-0.5, 0.5, 0.5],
    ],
  },
  {
    offset: [0, 0, -1],
    corners: [
      [0.5, -0.5, -0.5],
      [-0.5, -0.5, -0.5],
      [-0.5, 0.5, -0.5],
      [0.5, 0.5, -0.5],
    ],
  },
];

export type VolumeOperator =
  | { type: 'fillPreset'; preset: VolumePreset }
  | { type: 'clearGrid'; grid: string }
  | { type: 'scaleGrid'; grid: string; factor: number }
  | { type: 'invertGrid'; grid: string }
  | { type: 'blurGrid'; grid: string; iterations: number }
  | { type: 'addGrid'; name: string; gridType: VolumeGridType; background: number }
  | { type: 'deleteGrid'; grid: string }
  | { type: 'renameGrid'; grid: string; name: string }
  | { type: 'setResolution'; resolution: [number, number, number] }
  | {
      type: 'paintSphere';
      grid: string;
      centre: Vec3;
      radius: number;
      value: number;
      mode: 'add' | 'set' | 'subtract';
    };
export { applyVolumeOperator } from './apply-volume-operator';
export { defaultVolume } from './default-volume';
export { evaluateVolumeMesh } from './evaluate-volume-mesh';
export { normalizeVolume } from './normalize-volume';
export { volumeSlice } from './volume-slice';
export { volumeStatistics } from './volume-statistics';
