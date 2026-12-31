import type { BlenderVolume, BlenderVolumeGrid } from './scene-types';

export const densityGrid = (volume: BlenderVolume): BlenderVolumeGrid =>
  volume.grids.find((grid) => grid.name === volume.shader.densityAttribute) ??
  volume.grids.find((grid) => grid.name === 'density') ??
  (volume.grids[0] as BlenderVolumeGrid);
