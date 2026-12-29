/**
 * Geometry Nodes simulation + repeat zones (Blender parity §9,
 * PLAN 98): the pure zone engine — typed state items, repeat-zone
 * iteration with intermediate-iteration inspection, and simulation
 * frame stepping with substeps plus a bake cache.
 *
 * The node-graph evaluator supplies the per-iteration / per-substep
 * step function; this module owns the zone semantics around it:
 * state is validated against the declared items before and after
 * every step, iteration/frame counts are capped, and a bake is
 * keyed by its inputs so a changed input refuses stale frames
 * instead of serving them. Fail-closed with named issues: a step
 * that drops, renames or retypes a state item is reported, never
 * silently coerced. Wiring into the geometry-nodes evaluator and
 * the cache/bake UI remain.
 */

export type ZoneStateType = 'float' | 'int' | 'bool' | 'vector';
export type ZoneStateValue = number | boolean | readonly [number, number, number];

export interface ZoneStateItem {
  name: string;
  type: ZoneStateType;
}

export type ZoneState = Readonly<Record<string, ZoneStateValue>>;

export interface ZoneIssue {
  code:
    | 'duplicate-state-item'
    | 'missing-state-item'
    | 'unknown-state-item'
    | 'state-type-mismatch'
    | 'iterations-out-of-range'
    | 'frames-out-of-range'
    | 'substeps-out-of-range'
    | 'bake-input-changed'
    | 'bake-frame-missing';
  message: string;
}

export const MAX_REPEAT_ITERATIONS = 10_000;
export const MAX_SIMULATION_FRAMES = 100_000;
export const MAX_SIMULATION_SUBSTEPS = 1_000;

function valueMatchesType(type: ZoneStateType, value: ZoneStateValue): boolean {
  switch (type) {
    case 'float':
      return typeof value === 'number' && Number.isFinite(value);
    case 'int':
      return typeof value === 'number' && Number.isInteger(value);
    case 'bool':
      return typeof value === 'boolean';
    case 'vector':
      return (
        Array.isArray(value) &&
        value.length === 3 &&
        value.every((component) => typeof component === 'number' && Number.isFinite(component))
      );
  }
}

function copyState(state: ZoneState): Record<string, ZoneStateValue> {
  const copy: Record<string, ZoneStateValue> = {};
  for (const [name, value] of Object.entries(state)) {
    copy[name] = Array.isArray(value) ? [value[0], value[1], value[2]] : value;
  }
  return copy;
}

/** Validate a state record against the declared zone state items. */
export function validateZoneState(items: readonly ZoneStateItem[], state: ZoneState): ZoneIssue[] {
  const issues: ZoneIssue[] = [];
  const declared = new Set<string>();
  for (const item of items) {
    if (declared.has(item.name)) {
      issues.push({
        code: 'duplicate-state-item',
        message: `State item "${item.name}" is declared more than once.`,
      });
    }
    declared.add(item.name);
    const value = state[item.name];
    if (value === undefined) {
      issues.push({
        code: 'missing-state-item',
        message: `State item "${item.name}" (${item.type}) has no value.`,
      });
    } else if (!valueMatchesType(item.type, value)) {
      issues.push({
        code: 'state-type-mismatch',
        message: `State item "${item.name}" is declared ${item.type} but holds ${JSON.stringify(value)}.`,
      });
    }
  }
  for (const name of Object.keys(state)) {
    if (!declared.has(name)) {
      issues.push({
        code: 'unknown-state-item',
        message: `State carries "${name}", which the zone does not declare.`,
      });
    }
  }
  return issues;
}

export interface RepeatZoneResult {
  ok: boolean;
  issues: ZoneIssue[];
  /** State after the last completed iteration (initial state on refusal). */
  state: ZoneState;
  iterationsRun: number;
  /** Snapshot after each completed iteration, for inspection. */
  intermediate: ZoneState[];
}

/**
 * Repeat zone: run `step` `iterations` times, threading the typed
 * state through. The step receives the 0-based iteration index and
 * the current state and returns the next state. Every intermediate
 * state is snapshotted for inspection; a step that breaks the
 * declared state shape stops the zone at that iteration with the
 * named issue, keeping the snapshots gathered so far.
 */
export function runRepeatZone(input: {
  items: readonly ZoneStateItem[];
  initial: ZoneState;
  iterations: number;
  step: (iteration: number, state: ZoneState) => ZoneState;
}): RepeatZoneResult {
  const intermediate: ZoneState[] = [];
  if (
    !Number.isInteger(input.iterations) ||
    input.iterations < 0 ||
    input.iterations > MAX_REPEAT_ITERATIONS
  ) {
    return {
      ok: false,
      issues: [
        {
          code: 'iterations-out-of-range',
          message: `Repeat iterations must be an integer in [0, ${MAX_REPEAT_ITERATIONS}], got ${input.iterations}.`,
        },
      ],
      state: copyState(input.initial),
      iterationsRun: 0,
      intermediate,
    };
  }
  const initialIssues = validateZoneState(input.items, input.initial);
  if (initialIssues.length > 0) {
    return {
      ok: false,
      issues: initialIssues,
      state: copyState(input.initial),
      iterationsRun: 0,
      intermediate,
    };
  }
  let state = copyState(input.initial);
  for (let iteration = 0; iteration < input.iterations; iteration++) {
    const next = input.step(iteration, copyState(state));
    const issues = validateZoneState(input.items, next);
    if (issues.length > 0) {
      return { ok: false, issues, state, iterationsRun: iteration, intermediate };
    }
    state = copyState(next);
    intermediate.push(copyState(state));
  }
  return { ok: true, issues: [], state, iterationsRun: input.iterations, intermediate };
}

export interface SimulationStepContext {
  frame: number;
  substep: number;
  substeps: number;
  /** Frame fraction this substep advances: 1 / substeps. */
  delta: number;
}

export interface SimulationBake {
  /** Caller-supplied key over everything the simulation reads. */
  inputKey: string;
  startFrame: number;
  endFrame: number;
  substeps: number;
  /** Baked state per frame, startFrame..endFrame inclusive. */
  frames: ReadonlyMap<number, ZoneState>;
}

export interface SimulationZoneResult {
  ok: boolean;
  issues: ZoneIssue[];
  bake: SimulationBake | undefined;
}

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
