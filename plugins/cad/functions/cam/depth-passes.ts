import { clamp } from './clamp';

export function depthPasses(topZ: number, depth: number, stepdown: number): number[] {
  const passes: number[] = [];
  const step = clamp(stepdown, 0.05, Math.max(depth, 0.05));
  for (let d = step; d < depth - 1e-9; d += step) passes.push(topZ - d);
  passes.push(topZ - depth);
  return passes.slice(0, 500);
}
