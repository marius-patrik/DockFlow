import { defaultVolumeShader } from './default-volume-shader';
import type { VolumePreset } from './evaluate-volume';
import { valueNoise } from './evaluate-volume-value-noise';
import { normalizeVolume } from './normalize-volume';
import type { BlenderVolume, BlenderVolumeGrid } from './scene-types';
import { volumeCellCount } from './volume-cell-count';
import { volumeIndex } from './volume-index';

function presetDensity(preset: VolumePreset, u: number, v: number, w: number): number {
  // u/v/w are normalised domain coordinates in [-1, 1].
  const radius = Math.hypot(u, v, w);
  switch (preset) {
    case 'fog':
      return 0.5;
    case 'smoke':
      return Math.exp(-radius * radius * 3);
    case 'cloud': {
      const falloff = Math.max(0, 1 - radius * radius);
      const fbm =
        valueNoise(u * 2 + 7, v * 2 + 3, w * 2 + 5) * 0.6 +
        valueNoise(u * 4 + 13, v * 4 + 11, w * 4 + 17) * 0.3 +
        valueNoise(u * 8 + 23, v * 8 + 19, w * 8 + 29) * 0.1;
      return Math.max(0, fbm - 0.35) * falloff * 2.5;
    }
    default:
      return 0;
  }
}

/** A fresh volume: 24^3 domain of 2 units, density (+ temperature
 * for smoke/cloud, mirroring a fluid sim's grid set). */
export function defaultVolume(preset: VolumePreset = 'smoke'): BlenderVolume {
  const resolution: [number, number, number] = [24, 24, 24];
  const cells = volumeCellCount(resolution);
  const density = new Array<number>(cells).fill(0);
  const temperature = new Array<number>(cells).fill(0);
  for (let z = 0; z < resolution[2]; z++) {
    for (let y = 0; y < resolution[1]; y++) {
      for (let x = 0; x < resolution[0]; x++) {
        const u = ((x + 0.5) / resolution[0]) * 2 - 1;
        const v = ((y + 0.5) / resolution[1]) * 2 - 1;
        const w = ((z + 0.5) / resolution[2]) * 2 - 1;
        const index = volumeIndex(resolution, x, y, z);
        density[index] = presetDensity(preset, u, v, w);
        temperature[index] = (density[index] as number) * 1000;
      }
    }
  }
  const grids: BlenderVolumeGrid[] = [
    { name: 'density', type: 'float', background: 0, values: density },
  ];
  if (preset === 'smoke' || preset === 'cloud') {
    grids.push({ name: 'temperature', type: 'float', background: 0, values: temperature });
  }
  return normalizeVolume({
    resolution,
    size: [2, 2, 2],
    grids,
    stepRate: 1,
    clipMin: 0,
    clipMax: 1e6,
    threshold: 0.25,
    display: 'mesh',
    sliceAxis: 2,
    slicePosition: 0.5,
    shader: defaultVolumeShader(),
  });
}
