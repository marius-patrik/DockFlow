import { gridComponents } from './grid-components';
import type { BlenderVolumeGrid } from './scene-types';
import { volumeCellCount } from './volume-cell-count';
import { volumeIndex } from './volume-index';

export function resampleGrid(
  grid: BlenderVolumeGrid,
  from: [number, number, number],
  to: [number, number, number],
): BlenderVolumeGrid {
  const components = gridComponents(grid.type);
  const values = new Array<number>(volumeCellCount(to) * components).fill(grid.background);
  const sample = (u: number, v: number, w: number, component: number) => {
    // Trilinear sample at normalised coordinates.
    const coords = [u * from[0] - 0.5, v * from[1] - 0.5, w * from[2] - 0.5];
    const base = coords.map((coord) => Math.floor(coord));
    const frac = coords.map((coord, axis) => coord - (base[axis] as number));
    let result = 0;
    for (let dz = 0; dz <= 1; dz++)
      for (let dy = 0; dy <= 1; dy++)
        for (let dx = 0; dx <= 1; dx++) {
          const x = Math.min(from[0] - 1, Math.max(0, (base[0] as number) + dx));
          const y = Math.min(from[1] - 1, Math.max(0, (base[1] as number) + dy));
          const z = Math.min(from[2] - 1, Math.max(0, (base[2] as number) + dz));
          const weight =
            (dx ? (frac[0] as number) : 1 - (frac[0] as number)) *
            (dy ? (frac[1] as number) : 1 - (frac[1] as number)) *
            (dz ? (frac[2] as number) : 1 - (frac[2] as number));
          result +=
            weight *
            (grid.values[volumeIndex(from, x, y, z) * components + component] ?? grid.background);
        }
    return result;
  };
  for (let z = 0; z < to[2]; z++)
    for (let y = 0; y < to[1]; y++)
      for (let x = 0; x < to[0]; x++)
        for (let component = 0; component < components; component++) {
          values[volumeIndex(to, x, y, z) * components + component] = sample(
            (x + 0.5) / to[0],
            (y + 0.5) / to[1],
            (z + 0.5) / to[2],
            component,
          );
        }
  return { ...grid, values };
}
