import { densityGrid } from './density-grid';
import type { BlenderVolume } from './scene-types';
import { volumeIndex } from './volume-index';

/** Density at a voxel with clipping applied (0 outside the domain). */
export function clippedDensity(volume: BlenderVolume, x: number, y: number, z: number): number {
  const [rx, ry, rz] = volume.resolution;
  if (x < 0 || y < 0 || z < 0 || x >= rx || y >= ry || z >= rz) return 0;
  const value = densityGrid(volume).values[volumeIndex(volume.resolution, x, y, z)] ?? 0;
  return value < volume.clipMin || value > volume.clipMax ? 0 : value;
}
