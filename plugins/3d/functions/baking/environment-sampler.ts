import { activeWorld } from '../active-world';
import { evaluateWorld } from '../evaluate-world';
import type { BlenderSceneDocument, Vec3 } from '../scene-types';
import { clamp01 } from './clamp01';
import { mix3 } from './mix3';

/** Environment radiance along the surface normal: the active
 * world (slice 26) when the scene has one, else the neutral
 * gradient. Cached per rounded normal. */
export function environmentSampler(document: BlenderSceneDocument): (normal: Vec3) => Vec3 {
  const cache = new Map<string, Vec3>();
  const hasWorld = activeWorld(document) !== null;
  return (normal) => {
    const key = normal.map((v) => Math.round(v * 10) / 10).join(',');
    let hit = cache.get(key);
    if (!hit) {
      if (hasWorld) {
        hit = evaluateWorld(document, { direction: normal, rayType: 'diffuse' }).radiance;
      } else {
        const t = clamp01(normal[1] * 0.5 + 0.5);
        hit = mix3([0.12, 0.1, 0.09], [0.55, 0.65, 0.8], t);
      }
      cache.set(key, hit);
    }
    return hit;
  };
}
