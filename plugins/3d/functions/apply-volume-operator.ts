import { defaultVolume } from './default-volume';
import { MAX_VOLUME_GRIDS, type VolumeOperator } from './evaluate-volume';
import { clamp } from './evaluate-volume-clamp';
import { normalizeResolution } from './evaluate-volume-normalize-resolution';
import { resampleGrid } from './evaluate-volume-resample-grid';
import { gridComponents } from './grid-components';
import { normalizeVolume } from './normalize-volume';
import type { BlenderVolume, BlenderVolumeGrid } from './scene-types';
import { volumeCellCount } from './volume-cell-count';
import { volumeIndex } from './volume-index';
import { voxelCenter } from './voxel-center';

function resampleAll(source: BlenderVolume, resolution: [number, number, number]) {
  return source.grids.map((grid) => resampleGrid(grid, source.resolution, resolution));
}

function blurValues(volume: BlenderVolume, grid: BlenderVolumeGrid): number[] {
  const [rx, ry, rz] = volume.resolution;
  const components = gridComponents(grid.type);
  const next = [...grid.values];
  for (let z = 0; z < rz; z++)
    for (let y = 0; y < ry; y++)
      for (let x = 0; x < rx; x++)
        for (let component = 0; component < components; component++) {
          let sum = 0;
          let count = 0;
          for (let dz = -1; dz <= 1; dz++)
            for (let dy = -1; dy <= 1; dy++)
              for (let dx = -1; dx <= 1; dx++) {
                const nx = x + dx;
                const ny = y + dy;
                const nz = z + dz;
                if (nx < 0 || ny < 0 || nz < 0 || nx >= rx || ny >= ry || nz >= rz) continue;
                sum +=
                  grid.values[
                    volumeIndex(volume.resolution, nx, ny, nz) * components + component
                  ] ?? grid.background;
                count++;
              }
          next[volumeIndex(volume.resolution, x, y, z) * components + component] = sum / count;
        }
  return next;
}

/** Apply a volume operator, returning a new normalised volume.
 * Unknown grids and deleting the density grid are no-ops (the
 * server validates names for agent calls). */
export function applyVolumeOperator(input: BlenderVolume, operator: VolumeOperator): BlenderVolume {
  const volume = normalizeVolume(structuredClone(input));
  const gridOf = (name: string) => volume.grids.find((grid) => grid.name === name);
  switch (operator.type) {
    case 'fillPreset': {
      const fresh = defaultVolume(operator.preset);
      volume.grids = resampleAll(fresh, volume.resolution);
      break;
    }
    case 'clearGrid': {
      const grid = gridOf(operator.grid);
      if (grid) grid.values = grid.values.map(() => grid.background);
      break;
    }
    case 'scaleGrid': {
      const grid = gridOf(operator.grid);
      if (grid) grid.values = grid.values.map((value) => value * clamp(operator.factor, -100, 100));
      break;
    }
    case 'invertGrid': {
      const grid = gridOf(operator.grid);
      if (grid) {
        const max = Math.max(...grid.values, 0);
        grid.values = grid.values.map((value) => max - value);
      }
      break;
    }
    case 'blurGrid': {
      const grid = gridOf(operator.grid);
      if (grid) {
        const iterations = Math.round(clamp(operator.iterations, 1, 20));
        for (let i = 0; i < iterations; i++) grid.values = blurValues(volume, grid);
      }
      break;
    }
    case 'addGrid': {
      if (volume.grids.length < MAX_VOLUME_GRIDS && !gridOf(operator.name)) {
        volume.grids.push({
          name: operator.name.slice(0, 100) || 'grid',
          type: operator.gridType,
          background: clamp(operator.background, -1e6, 1e6),
          values: new Array(
            volumeCellCount(volume.resolution) * gridComponents(operator.gridType),
          ).fill(clamp(operator.background, -1e6, 1e6)),
        });
      }
      break;
    }
    case 'deleteGrid': {
      if (operator.grid !== 'density') {
        volume.grids = volume.grids.filter((grid) => grid.name !== operator.grid);
      }
      break;
    }
    case 'renameGrid': {
      const grid = gridOf(operator.grid);
      if (grid && operator.grid !== 'density' && !gridOf(operator.name)) {
        grid.name = operator.name.slice(0, 100) || grid.name;
      }
      break;
    }
    case 'setResolution': {
      const resolution = normalizeResolution(operator.resolution);
      volume.grids = volume.grids.map((grid) => resampleGrid(grid, volume.resolution, resolution));
      volume.resolution = resolution;
      break;
    }
    case 'paintSphere': {
      const grid = gridOf(operator.grid);
      if (grid && grid.type === 'float') {
        const [rx, ry, rz] = volume.resolution;
        const radius = clamp(operator.radius, 0.001, 1000);
        for (let z = 0; z < rz; z++)
          for (let y = 0; y < ry; y++)
            for (let x = 0; x < rx; x++) {
              const centre = voxelCenter(volume, x, y, z);
              const distance = Math.hypot(
                centre[0] - operator.centre[0],
                centre[1] - operator.centre[1],
                centre[2] - operator.centre[2],
              );
              if (distance > radius) continue;
              const falloff = 0.5 + 0.5 * Math.cos((distance / radius) * Math.PI);
              const index = volumeIndex(volume.resolution, x, y, z);
              const current = grid.values[index] ?? 0;
              grid.values[index] =
                operator.mode === 'set'
                  ? current + (operator.value - current) * falloff
                  : operator.mode === 'add'
                    ? current + operator.value * falloff
                    : Math.max(0, current - operator.value * falloff);
            }
      }
      break;
    }
  }
  return normalizeVolume(volume);
}
