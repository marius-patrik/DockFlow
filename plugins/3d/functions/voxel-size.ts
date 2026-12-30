import type { BlenderVolume, Vec3 } from './scene-types';

export const voxelSize = (volume: BlenderVolume): Vec3 => [
  volume.size[0] / volume.resolution[0],
  volume.size[1] / volume.resolution[1],
  volume.size[2] / volume.resolution[2],
];
