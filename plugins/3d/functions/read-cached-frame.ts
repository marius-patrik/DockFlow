import { bakedFrame } from './baked-frame';
import type { SimulationBakeCache, ZoneIssue, ZoneState } from './simulation-repeat-zones';

export function readCachedFrame(
  cache: SimulationBakeCache,
  frame: number,
  currentInputKey: string,
): { ok: boolean; issues: ZoneIssue[]; state: ZoneState | undefined } {
  if (!cache.bake) {
    return {
      ok: false,
      issues: [{ code: 'bake-cache-empty', message: 'No simulation bake is cached; bake first.' }],
      state: undefined,
    };
  }
  return bakedFrame(cache.bake, frame, currentInputKey);
}
