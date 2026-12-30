import { defaultPathfinderOptions } from './default-pathfinder-options';
import type { PathfinderOptions } from './path-operations';

export function normalizePathfinderOptions(input: unknown): PathfinderOptions {
  const raw = (input ?? {}) as Record<string, unknown>;
  const defaults = defaultPathfinderOptions();
  const precision = Number(raw.precision);
  return {
    precision: Number.isFinite(precision)
      ? Math.min(6, Math.max(0, Math.round(precision)))
      : defaults.precision,
    removeRedundantPoints:
      typeof raw.removeRedundantPoints === 'boolean'
        ? raw.removeRedundantPoints
        : defaults.removeRedundantPoints,
    divideRemoveUnpainted:
      typeof raw.divideRemoveUnpainted === 'boolean'
        ? raw.divideRemoveUnpainted
        : defaults.divideRemoveUnpainted,
    outlineRemoveUnpainted:
      typeof raw.outlineRemoveUnpainted === 'boolean'
        ? raw.outlineRemoveUnpainted
        : defaults.outlineRemoveUnpainted,
  };
}
