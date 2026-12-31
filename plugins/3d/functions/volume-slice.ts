import { densityGrid } from './density-grid';
import { clamp } from './evaluate-volume-clamp';
import { gridComponents } from './grid-components';
import { normalizeVolume } from './normalize-volume';
import type { BlenderVolume } from './scene-types';
import { volumeIndex } from './volume-index';

/** One 2D slice of a grid (density by default) as row-major values,
 * for slice display and agent inspection. */
export function volumeSlice(
  input: BlenderVolume,
  axis: 0 | 1 | 2,
  position: number,
  gridName?: string,
): { width: number; height: number; values: number[]; min: number; max: number } {
  const volume = normalizeVolume(input);
  const grid = volume.grids.find((candidate) => candidate.name === gridName) ?? densityGrid(volume);
  const [rx, ry, rz] = volume.resolution;
  const dims = [rx, ry, rz];
  const fixed = Math.min(
    (dims[axis] as number) - 1,
    Math.max(0, Math.floor(clamp(position, 0, 1) * (dims[axis] as number))),
  );
  const [widthAxis, heightAxis] = axis === 0 ? [1, 2] : axis === 1 ? [0, 2] : [0, 1];
  const width = dims[widthAxis as number] as number;
  const height = dims[heightAxis as number] as number;
  const values: number[] = [];
  let min = Infinity;
  let max = -Infinity;
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const coord = [0, 0, 0];
      coord[axis] = fixed;
      coord[widthAxis as number] = col;
      coord[heightAxis as number] = row;
      const value =
        grid.values[
          volumeIndex(
            volume.resolution,
            coord[0] as number,
            coord[1] as number,
            coord[2] as number,
          ) * gridComponents(grid.type)
        ] ?? grid.background;
      values.push(value);
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
  }
  return { width, height, values, min: values.length ? min : 0, max: values.length ? max : 0 };
}
