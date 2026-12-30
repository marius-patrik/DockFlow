/**
 * Simulation-zone bake frame-range management (Blender parity §9/§11,
 * PLAN 67): resume, extend and truncate an existing bake instead of
 * re-baking from the start frame.
 *
 * Blender's simulation cache is managed by frame range: extending
 * the scene range past a bake resumes stepping from the last baked
 * frame, shortening it drops the tail, and changing the simulation
 * inputs (or the substep count the frames were stepped with) makes
 * the whole cache stale. `planSimulationBakeRange` is that decision
 * as a pure function the evaluator / cache UI can act on;
 * `extendSimulationBake` and `truncateSimulationBake` carry the
 * extend/truncate actions out. Fail-closed with named issues: a
 * bake with a gap, an invalid frame state, a changed input key or a
 * mismatched substep count is refused whole, never partially reused,
 * and the caller's bake is never mutated.
 */

import {
  MAX_SIMULATION_FRAMES,
  runSimulationZone,
  type SimulationBake,
  type SimulationStepContext,
  validateZoneState,
  type ZoneIssue,
  type ZoneState,
  type ZoneStateItem,
} from './simulation-repeat-zones';

export interface BakeRangeIssue {
  code:
    | ZoneIssue['code']
    | 'bake-missing'
    | 'bake-start-frame-changed'
    | 'bake-substeps-changed'
    | 'bake-not-contiguous'
    | 'bake-end-frame-out-of-range';
  message: string;
}

export type BakeRangeAction = 'reuse' | 'extend' | 'truncate' | 'rebake';

export interface BakeRangePlan {
  /** False only when the desired range itself is invalid. */
  ok: boolean;
  action: BakeRangeAction;
  /** Why this action; empty for a plain reuse. */
  issues: BakeRangeIssue[];
  /** First frame that still needs stepping (extend/rebake only). */
  stepFromFrame: number | undefined;
  /** Frames already baked that the desired range keeps. */
  reusedFrames: number;
}

function copyState(state: ZoneState): Record<string, ZoneState[string]> {
  const copy: Record<string, ZoneState[string]> = {};
  for (const [name, value] of Object.entries(state)) {
    copy[name] = Array.isArray(value) ? [value[0], value[1], value[2]] : value;
  }
  return copy;
}

function copyBake(bake: SimulationBake, endFrame: number): SimulationBake {
  const frames = new Map<number, ZoneState>();
  for (let frame = bake.startFrame; frame <= endFrame; frame++) {
    const state = bake.frames.get(frame);
    if (state !== undefined) frames.set(frame, copyState(state));
  }
  return {
    inputKey: bake.inputKey,
    startFrame: bake.startFrame,
    endFrame,
    substeps: bake.substeps,
    frames,
  };
}

/**
 * Decide how an existing bake serves a desired frame range: reuse it
 * as-is, extend it by resuming from its last frame, truncate its
 * tail, or re-bake from scratch (no bake, changed inputs, changed
 * start frame or changed substeps — cached frames stepped under
 * other settings are stale, never silently served).
 */
export function planSimulationBakeRange(
  bake: SimulationBake | undefined,
  desired: { startFrame: number; endFrame: number; substeps: number; inputKey: string },
): BakeRangePlan {
  const frameCount = desired.endFrame - desired.startFrame + 1;
  if (
    !Number.isInteger(desired.startFrame) ||
    !Number.isInteger(desired.endFrame) ||
    frameCount < 1 ||
    frameCount > MAX_SIMULATION_FRAMES
  ) {
    return {
      ok: false,
      action: 'rebake',
      issues: [
        {
          code: 'frames-out-of-range',
          message: `Simulation frames must span 1..${MAX_SIMULATION_FRAMES} frames, got ${desired.startFrame}..${desired.endFrame}.`,
        },
      ],
      stepFromFrame: undefined,
      reusedFrames: 0,
    };
  }
  const rebake = (issue: BakeRangeIssue): BakeRangePlan => ({
    ok: true,
    action: 'rebake',
    issues: [issue],
    stepFromFrame: desired.startFrame,
    reusedFrames: 0,
  });
  if (bake === undefined) {
    return rebake({
      code: 'bake-missing',
      message: 'No simulation bake exists yet; bake the full frame range.',
    });
  }
  if (desired.inputKey !== bake.inputKey) {
    return rebake({
      code: 'bake-input-changed',
      message: 'Simulation inputs changed since this bake; re-bake the full frame range.',
    });
  }
  if (desired.startFrame !== bake.startFrame) {
    return rebake({
      code: 'bake-start-frame-changed',
      message: `Bake starts at frame ${bake.startFrame}, not ${desired.startFrame}; cached frames cannot be shifted, re-bake.`,
    });
  }
  if (desired.substeps !== bake.substeps) {
    return rebake({
      code: 'bake-substeps-changed',
      message: `Bake was stepped with ${bake.substeps} substeps, not ${desired.substeps}; re-bake so every frame shares one stepping.`,
    });
  }
  if (desired.endFrame === bake.endFrame) {
    return {
      ok: true,
      action: 'reuse',
      issues: [],
      stepFromFrame: undefined,
      reusedFrames: frameCount,
    };
  }
  if (desired.endFrame > bake.endFrame) {
    return {
      ok: true,
      action: 'extend',
      issues: [],
      stepFromFrame: bake.endFrame,
      reusedFrames: bake.endFrame - bake.startFrame + 1,
    };
  }
  return {
    ok: true,
    action: 'truncate',
    issues: [],
    stepFromFrame: undefined,
    reusedFrames: frameCount,
  };
}

export interface BakeRangeResult {
  ok: boolean;
  issues: BakeRangeIssue[];
  bake: SimulationBake | undefined;
}

/**
 * Resume a bake: step from its last baked frame to `endFrame`,
 * keeping every already-baked frame exactly as it was. Refuses a
 * stale input key, a non-extending end frame, a total span over the
 * frame cap, and a bake that is not contiguous with valid typed
 * state at every frame. A step that breaks the state shape refuses
 * the whole extension; the original bake is left untouched.
 */
export function extendSimulationBake(input: {
  items: readonly ZoneStateItem[];
  bake: SimulationBake;
  endFrame: number;
  inputKey: string;
  step: (context: SimulationStepContext, state: ZoneState) => ZoneState;
}): BakeRangeResult {
  const { bake } = input;
  if (input.inputKey !== bake.inputKey) {
    return {
      ok: false,
      issues: [
        {
          code: 'bake-input-changed',
          message: 'Simulation inputs changed since this bake; re-bake instead of extending.',
        },
      ],
      bake: undefined,
    };
  }
  if (!Number.isInteger(input.endFrame) || input.endFrame <= bake.endFrame) {
    return {
      ok: false,
      issues: [
        {
          code: 'bake-end-frame-out-of-range',
          message: `Extending a bake ending at frame ${bake.endFrame} needs a later end frame, got ${input.endFrame}.`,
        },
      ],
      bake: undefined,
    };
  }
  if (input.endFrame - bake.startFrame + 1 > MAX_SIMULATION_FRAMES) {
    return {
      ok: false,
      issues: [
        {
          code: 'frames-out-of-range',
          message: `Extended bake would span ${input.endFrame - bake.startFrame + 1} frames, over the ${MAX_SIMULATION_FRAMES} cap.`,
        },
      ],
      bake: undefined,
    };
  }
  for (let frame = bake.startFrame; frame <= bake.endFrame; frame++) {
    const state = bake.frames.get(frame);
    if (state === undefined) {
      return {
        ok: false,
        issues: [
          {
            code: 'bake-not-contiguous',
            message: `Bake is missing frame ${frame} inside ${bake.startFrame}..${bake.endFrame}; refusing to resume from a gapped cache.`,
          },
        ],
        bake: undefined,
      };
    }
    const issues = validateZoneState(input.items, state);
    if (issues.length > 0) return { ok: false, issues, bake: undefined };
  }
  const lastState = bake.frames.get(bake.endFrame);
  if (lastState === undefined) throw new Error('contiguity checked above');
  const resumed = runSimulationZone({
    items: input.items,
    initial: copyState(lastState),
    startFrame: bake.endFrame,
    endFrame: input.endFrame,
    substeps: bake.substeps,
    inputKey: bake.inputKey,
    step: input.step,
  });
  if (!resumed.ok || resumed.bake === undefined) {
    return { ok: false, issues: resumed.issues, bake: undefined };
  }
  const extended = copyBake(bake, bake.endFrame);
  const frames = new Map(extended.frames);
  for (const [frame, state] of resumed.bake.frames) {
    if (frame > bake.endFrame) frames.set(frame, copyState(state));
  }
  return {
    ok: true,
    issues: [],
    bake: { ...extended, endFrame: input.endFrame, frames },
  };
}

/**
 * Shorten a bake to an earlier end frame, dropping the tail frames.
 * The result is a deep copy; the original bake keeps its full range.
 * Refuses an end frame before the bake starts or past its end
 * (that is an extend, not a truncate).
 */
export function truncateSimulationBake(bake: SimulationBake, endFrame: number): BakeRangeResult {
  if (!Number.isInteger(endFrame) || endFrame < bake.startFrame || endFrame > bake.endFrame) {
    return {
      ok: false,
      issues: [
        {
          code: 'bake-end-frame-out-of-range',
          message: `Truncating a bake spanning ${bake.startFrame}..${bake.endFrame} needs an end frame inside that range, got ${endFrame}.`,
        },
      ],
      bake: undefined,
    };
  }
  for (let frame = bake.startFrame; frame <= endFrame; frame++) {
    if (bake.frames.get(frame) === undefined) {
      return {
        ok: false,
        issues: [
          {
            code: 'bake-not-contiguous',
            message: `Bake is missing frame ${frame} inside ${bake.startFrame}..${bake.endFrame}; refusing to truncate a gapped cache.`,
          },
        ],
        bake: undefined,
      };
    }
  }
  return { ok: true, issues: [], bake: copyBake(bake, endFrame) };
}
