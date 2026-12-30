import { MAX_VOLUME_GRIDS } from './evaluate-volume';
import { clamp } from './evaluate-volume-clamp';
import { normalizeResolution } from './evaluate-volume-normalize-resolution';
import { gridComponents } from './grid-components';
import type { BlenderVolume, BlenderVolumeGrid, Vec3, VolumeGridType } from './scene-types';
import { volumeCellCount } from './volume-cell-count';

function normalizeGrid(
  grid: BlenderVolumeGrid,
  cells: number,
  fallbackName: string,
): BlenderVolumeGrid {
  const type: VolumeGridType = ['float', 'vector', 'color'].includes(grid.type)
    ? grid.type
    : 'float';
  const expected = cells * gridComponents(type);
  const background = clamp(grid.background, -1e6, 1e6);
  const values = Array.from({ length: expected }, (_, i) => {
    const value = grid.values[i];
    return value === undefined ? background : clamp(value, -1e6, 1e6);
  });
  return {
    ...(grid.id ? { id: grid.id } : {}),
    name: (grid.name || fallbackName).slice(0, 100),
    type,
    background,
    values,
  };
}

/** Clamp/repair a volume: resolution + cell cap, domain size, grid
 * value lengths, unique grid names, a density grid always present,
 * shader/clipping/step-rate ranges. */
export function normalizeVolume(volume: BlenderVolume): BlenderVolume {
  const resolution = normalizeResolution(volume.resolution);
  const cells = volumeCellCount(resolution);
  const seen = new Set<string>();
  const grids: BlenderVolumeGrid[] = [];
  for (const grid of volume.grids.slice(0, MAX_VOLUME_GRIDS)) {
    const normalized = normalizeGrid(grid, cells, `grid.${grids.length + 1}`);
    let name = normalized.name;
    let suffix = 1;
    while (seen.has(name)) name = `${normalized.name}.${String(suffix++).padStart(3, '0')}`;
    seen.add(name);
    grids.push({ ...normalized, name });
  }
  if (!grids.some((grid) => grid.name === 'density' && grid.type === 'float')) {
    grids.unshift({
      name: 'density',
      type: 'float',
      background: 0,
      values: new Array(cells).fill(0),
    });
  }
  const shader = volume.shader;
  return {
    resolution,
    size: volume.size.map((axis) => clamp(axis, 0.01, 1000)) as Vec3,
    grids: grids.slice(0, MAX_VOLUME_GRIDS),
    stepRate: clamp(volume.stepRate, 0.01, 10),
    clipMin: clamp(volume.clipMin, 0, 1e6),
    clipMax: Math.max(clamp(volume.clipMin, 0, 1e6), clamp(volume.clipMax, 0, 1e6)),
    threshold: clamp(volume.threshold, 0, 1e6),
    display: ['mesh', 'wire', 'bounds', 'slice'].includes(volume.display) ? volume.display : 'mesh',
    sliceAxis: ([0, 1, 2].includes(volume.sliceAxis) ? volume.sliceAxis : 2) as 0 | 1 | 2,
    slicePosition: clamp(volume.slicePosition, 0, 1),
    shader: {
      densityAttribute: (shader.densityAttribute || 'density').slice(0, 100),
      densityScale: clamp(shader.densityScale, 0, 1000),
      color: /^#[0-9a-fA-F]{6}$/.test(shader.color) ? shader.color : '#ffffff',
      anisotropy: clamp(shader.anisotropy, -0.99, 0.99),
      absorptionColor: /^#[0-9a-fA-F]{6}$/.test(shader.absorptionColor)
        ? shader.absorptionColor
        : '#000000',
      emissionStrength: clamp(shader.emissionStrength, 0, 1000),
      emissionColor: /^#[0-9a-fA-F]{6}$/.test(shader.emissionColor)
        ? shader.emissionColor
        : '#000000',
      blackbodyIntensity: clamp(shader.blackbodyIntensity, 0, 1000),
      temperatureAttribute: (shader.temperatureAttribute || 'temperature').slice(0, 100),
    },
  };
}
