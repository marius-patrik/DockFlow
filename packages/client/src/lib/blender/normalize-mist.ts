import type { BlenderMistFalloff, BlenderWorldMist } from './scene-types';
import { clampNum } from './worlds-clamp-num';

export function normalizeMist(value: unknown): BlenderWorldMist {
  const raw = (value ?? {}) as Partial<BlenderWorldMist>;
  const falloffs: BlenderMistFalloff[] = ['quadratic', 'linear', 'inverseQuadratic'];
  return {
    use: raw.use === true,
    start: clampNum(raw.start, 0, 100000, 5),
    depth: clampNum(raw.depth, 0.01, 100000, 25),
    height: clampNum(raw.height, -100000, 100000, 0),
    falloff: falloffs.includes(raw.falloff as BlenderMistFalloff)
      ? (raw.falloff as BlenderMistFalloff)
      : 'quadratic',
  };
}
