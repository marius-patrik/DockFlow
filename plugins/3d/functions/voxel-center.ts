import type { BlenderVolume, Vec3 } from './scene-types';

/** World position of a voxel centre (domain centred on the origin). */
export function voxelCenter(volume: BlenderVolume, x: number, y: number, z: number): Vec3 {
  const [rx, ry, rz] = volume.resolution;
  return [
    ((x + 0.5) / rx - 0.5) * volume.size[0],
    ((y + 0.5) / ry - 0.5) * volume.size[1],
    ((z + 0.5) / rz - 0.5) * volume.size[2],
  ];
}
