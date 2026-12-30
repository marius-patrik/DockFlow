import type { BlenderWorldMist } from './scene-types';

export function defaultMist(): BlenderWorldMist {
  return { use: false, start: 5, depth: 25, height: 0, falloff: 'quadratic' };
}
