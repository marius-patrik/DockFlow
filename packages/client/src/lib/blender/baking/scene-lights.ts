import { evaluateLight } from '../evaluate-light';
import type { BlenderSceneDocument, Vec3 } from '../scene-types';
import type { BakeLight } from './baking-types';
import { clamp } from './clamp';
import { normalize3 } from './normalize3';
import { rotateEuler } from './rotate-euler';

export function sceneLights(document: BlenderSceneDocument): BakeLight[] {
  const lights: BakeLight[] = [];
  for (const object of document.objects) {
    if (object.kind !== 'light' || !object.light || !object.visible) continue;
    const { type, shadow } = object.light;
    const cache = new Map<number, { color: Vec3; intensity: number }>();
    lights.push({
      direction: normalize3(rotateEuler([0, 0, -1], object.transform.rotation)),
      position: type === 'sun' ? null : object.transform.position,
      shadow,
      sample: (distance) => {
        const key = Math.round(distance * 20) / 20;
        let hit = cache.get(key);
        if (!hit) {
          const evaluated = evaluateLight(document, object, { distance: key });
          const energy = evaluated.energy;
          const intensity =
            type === 'sun' ? clamp(energy / (energy + 2), 0, 1.5) * 1.6 : energy / (energy + 100);
          hit = { color: evaluated.colorLinear, intensity: Math.max(0, intensity) };
          cache.set(key, hit);
        }
        return hit;
      },
    });
  }
  if (!lights.length)
    lights.push({
      direction: normalize3([0.5, 0.8, 0.6]),
      position: null,
      shadow: false,
      sample: () => ({ color: [1, 1, 1] as Vec3, intensity: 0.9 }),
    });
  return lights;
}
