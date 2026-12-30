import { clippedDensity } from './clipped-density';
import type { VolumeStatistics } from './evaluate-volume';
import { normalizeVolume } from './normalize-volume';
import type { BlenderVolume, Vec3 } from './scene-types';
import { volumeCellCount } from './volume-cell-count';
import { voxelCenter } from './voxel-center';
import { voxelSize } from './voxel-size';

export function volumeStatistics(input: BlenderVolume): VolumeStatistics {
  const volume = normalizeVolume(input);
  const [rx, ry, rz] = volume.resolution;
  const size = voxelSize(volume);
  const voxelVolume = size[0] * size[1] * size[2];
  let activeVoxels = 0;
  let activeWeight = 0;
  let total = 0;
  let maxDensity = 0;
  const centroid: Vec3 = [0, 0, 0];
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let z = 0; z < rz; z++) {
    for (let y = 0; y < ry; y++) {
      for (let x = 0; x < rx; x++) {
        const value = clippedDensity(volume, x, y, z);
        total += value;
        maxDensity = Math.max(maxDensity, value);
        if (value >= volume.threshold && value > 0) {
          activeVoxels++;
          activeWeight += value;
          const centre = voxelCenter(volume, x, y, z);
          for (let axis = 0; axis < 3; axis++) {
            centroid[axis] = (centroid[axis] as number) + (centre[axis] as number) * value;
            min[axis] = Math.min(
              min[axis] as number,
              (centre[axis] as number) - (size[axis] as number) / 2,
            );
            max[axis] = Math.max(
              max[axis] as number,
              (centre[axis] as number) + (size[axis] as number) / 2,
            );
          }
        }
      }
    }
  }
  return {
    resolution: volume.resolution,
    cellCount: volumeCellCount(volume.resolution),
    grids: volume.grids.map((grid) => {
      let gridMin = Infinity;
      let gridMax = -Infinity;
      let sum = 0;
      for (const value of grid.values) {
        gridMin = Math.min(gridMin, value);
        gridMax = Math.max(gridMax, value);
        sum += value;
      }
      return {
        name: grid.name,
        type: grid.type,
        min: grid.values.length ? gridMin : 0,
        max: grid.values.length ? gridMax : 0,
        mean: grid.values.length ? sum / grid.values.length : 0,
      };
    }),
    activeVoxels,
    totalDensity: total * voxelVolume,
    maxDensity,
    meanDensity: total / volumeCellCount(volume.resolution),
    centroid: activeWeight > 0 ? (centroid.map((axis) => axis / activeWeight) as Vec3) : null,
    bounds: activeVoxels > 0 ? { min, max } : null,
    voxelSize: size,
  };
}
