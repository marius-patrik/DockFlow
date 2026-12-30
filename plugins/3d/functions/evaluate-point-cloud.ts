import type { PointAttributeType, PointAttributeValue, Vec3 } from './scene-types';

export const MAX_CLOUD_POINTS = 200_000;

export const MAX_POINT_ATTRIBUTES = 32;

export type PointCloudPreset = 'grid' | 'sphere' | 'box' | 'helix';

export const PALETTE = ['#e06c5b', '#e8b34b', '#7fb069', '#4b9fd8', '#9b7fd4', '#d86ba8'];

export interface PointCloudStatistics {
  pointCount: number;
  attributes: Array<{ name: string; type: PointAttributeType }>;
  bounds: { min: Vec3; max: Vec3 } | null;
  centroid: Vec3 | null;
  radius: { min: number; max: number; mean: number };
}

export type PointCloudOperator =
  | { type: 'fillPreset'; preset: PointCloudPreset }
  | { type: 'addPoint'; co: Vec3; radius: number; color: string }
  | { type: 'deletePoint'; index: number }
  | { type: 'duplicatePoint'; index: number; offset: Vec3 }
  | { type: 'movePoint'; index: number; co: Vec3 }
  | { type: 'setRadius'; radius: number; index?: number | undefined }
  | { type: 'setColor'; color: string; index?: number | undefined }
  | { type: 'translate'; offset: Vec3 }
  | { type: 'scale'; factor: number }
  | { type: 'scatter'; preset: PointCloudPreset; count: number; seed: number }
  | { type: 'clear' }
  | { type: 'addAttribute'; name: string; attributeType: PointAttributeType }
  | { type: 'deleteAttribute'; name: string }
  | { type: 'renameAttribute'; name: string; newName: string }
  | { type: 'setAttributeValue'; name: string; index: number; value: PointAttributeValue }
  | { type: 'fillAttribute'; name: string; value: PointAttributeValue };
export { applyPointCloudOperator } from './apply-point-cloud-operator';
export { defaultPointCloud } from './default-point-cloud';
export { evaluatePointCloudMesh } from './evaluate-point-cloud-mesh';
export { normalizePointCloud } from './normalize-point-cloud';
export { pointCloudStatistics } from './point-cloud-statistics';
