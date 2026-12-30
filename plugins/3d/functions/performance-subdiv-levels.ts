import type { BlenderObject } from './scene-types';

export function subdivLevels(object: BlenderObject): number {
  let levels = 0;
  for (const mod of object.modifiers ?? []) {
    if (mod.type === 'subdivision' && mod.showViewport) levels = Math.max(levels, mod.levels);
  }
  return levels;
}
