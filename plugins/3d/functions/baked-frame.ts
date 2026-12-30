import type { SimulationBake, ZoneIssue, ZoneState } from './simulation-repeat-zones';
import { copyState } from './simulation-repeat-zones-copy-state';

/**
 * Read one baked frame. Refuses (named issue, no state) when the
 * caller's current input key differs from the bake's — the inputs
 * changed since baking — or when the frame is outside the bake.
 */
export function bakedFrame(
  bake: SimulationBake,
  frame: number,
  currentInputKey: string,
): { ok: boolean; issues: ZoneIssue[]; state: ZoneState | undefined } {
  if (currentInputKey !== bake.inputKey) {
    return {
      ok: false,
      issues: [
        {
          code: 'bake-input-changed',
          message: 'Simulation inputs changed since this bake; re-bake before reading frames.',
        },
      ],
      state: undefined,
    };
  }
  const state = bake.frames.get(frame);
  if (state === undefined) {
    return {
      ok: false,
      issues: [
        {
          code: 'bake-frame-missing',
          message: `Frame ${frame} is outside the baked range ${bake.startFrame}..${bake.endFrame}.`,
        },
      ],
      state: undefined,
    };
  }
  return { ok: true, issues: [], state: copyState(state) };
}
