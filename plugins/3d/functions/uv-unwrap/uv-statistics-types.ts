import type { Vec3 } from '../scene-types';

export interface UvStatistics {
  maps: Array<{ name: string; active: boolean; render: boolean }>;
  seamCount: number;
  islandCount: number;
  islands: Array<{ faces: number; width: number; height: number; uvArea: number }>;
  coverage: number;
  pinnedCorners: number;
  distortion: { meanAreaRatio: number; maxAreaRatio: number; meanAngleDeg: number };
  texelDensity: { min: number; max: number; median: number };
  generatedBounds: { min: Vec3; max: Vec3 };
}
