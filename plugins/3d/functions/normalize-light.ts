import { HEX } from './scene-objects';
import { clamp } from './scene-objects-clamp';
import type { BlenderLight } from './scene-types';

export function normalizeLight(light: BlenderLight): BlenderLight {
  return {
    ...light,
    energy: clamp(light.energy, 0, 1_000_000, 1000),
    color: HEX.test(light.color) ? light.color : '#ffffff',
    radius: clamp(light.radius, 0, 1000, 0.1),
    sizeY: clamp(light.sizeY, 0.001, 1000, 1),
    spotSize: clamp(light.spotSize, 0.01, Math.PI, Math.PI / 3),
    spotBlend: clamp(light.spotBlend, 0, 1, 0.15),
    shadowRadius: clamp(light.shadowRadius, 0, 100, 1),
    cutoffDistance: clamp(light.cutoffDistance, 0, 100_000, 0),
    specularFactor: clamp(light.specularFactor, 0, 10, 1),
  };
}
