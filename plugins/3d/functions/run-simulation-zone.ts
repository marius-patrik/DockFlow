import {
  MAX_SIMULATION_FRAMES,
  MAX_SIMULATION_SUBSTEPS,
  type SimulationStepContext,
  type SimulationZoneResult,
  type ZoneState,
  type ZoneStateItem,
} from './simulation-repeat-zones';
import { copyState } from './simulation-repeat-zones-copy-state';
import { validateZoneState } from './validate-zone-state';

/**
 * Simulation zone: step the typed state from `startFrame` to
 * `endFrame` (inclusive), `substeps` steps per frame, and bake the
 * state at every frame. The start frame holds the initial state;
 * each later frame is reached by `substeps` step calls with
 * delta = 1/substeps. The bake records `inputKey` so stale frames
 * are refused after an input change (see `bakedFrame`).
 */
export function runSimulationZone(input: {
  items: readonly ZoneStateItem[];
  initial: ZoneState;
  startFrame: number;
  endFrame: number;
  substeps: number;
  inputKey: string;
  step: (context: SimulationStepContext, state: ZoneState) => ZoneState;
}): SimulationZoneResult {
  const frameCount = input.endFrame - input.startFrame + 1;
  if (
    !Number.isInteger(input.startFrame) ||
    !Number.isInteger(input.endFrame) ||
    frameCount < 1 ||
    frameCount > MAX_SIMULATION_FRAMES
  ) {
    return {
      ok: false,
      issues: [
        {
          code: 'frames-out-of-range',
          message: `Simulation frames must span 1..${MAX_SIMULATION_FRAMES} frames, got ${input.startFrame}..${input.endFrame}.`,
        },
      ],
      bake: undefined,
    };
  }
  if (
    !Number.isInteger(input.substeps) ||
    input.substeps < 1 ||
    input.substeps > MAX_SIMULATION_SUBSTEPS
  ) {
    return {
      ok: false,
      issues: [
        {
          code: 'substeps-out-of-range',
          message: `Simulation substeps must be an integer in [1, ${MAX_SIMULATION_SUBSTEPS}], got ${input.substeps}.`,
        },
      ],
      bake: undefined,
    };
  }
  const initialIssues = validateZoneState(input.items, input.initial);
  if (initialIssues.length > 0) {
    return { ok: false, issues: initialIssues, bake: undefined };
  }
  const frames = new Map<number, ZoneState>();
  let state = copyState(input.initial);
  frames.set(input.startFrame, copyState(state));
  for (let frame = input.startFrame + 1; frame <= input.endFrame; frame++) {
    for (let substep = 0; substep < input.substeps; substep++) {
      const next = input.step(
        { frame, substep, substeps: input.substeps, delta: 1 / input.substeps },
        copyState(state),
      );
      const issues = validateZoneState(input.items, next);
      if (issues.length > 0) {
        return { ok: false, issues, bake: undefined };
      }
      state = copyState(next);
    }
    frames.set(frame, copyState(state));
  }
  return {
    ok: true,
    issues: [],
    bake: {
      inputKey: input.inputKey,
      startFrame: input.startFrame,
      endFrame: input.endFrame,
      substeps: input.substeps,
      frames,
    },
  };
}
