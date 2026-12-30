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
 * silently coerced. A bake serialises to a plain record and
 * restores fail-closed (every frame present, every state
 * revalidated), cached frames scrub with subframe interpolation,
 * and a memory cache holds one bake with free/status. Wiring
 * into the geometry-nodes evaluator and the cache/bake UI remain.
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
    | 'bake-frame-missing'
    | 'bake-record-invalid'
    | 'bake-cache-empty';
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

/** Plain-JSON form of a bake, for disk/memory cache persistence. */
export interface SimulationBakeRecord {
  version: 1;
  inputKey: string;
  startFrame: number;
  endFrame: number;
  substeps: number;
  frames: { frame: number; state: Record<string, ZoneStateValue> }[];
}

export function serializeSimulationBake(bake: SimulationBake): SimulationBakeRecord {
  return {
    version: 1,
    inputKey: bake.inputKey,
    startFrame: bake.startFrame,
    endFrame: bake.endFrame,
    substeps: bake.substeps,
    frames: [...bake.frames.entries()]
      .sort(([a], [b]) => a - b)
      .map(([frame, state]) => ({ frame, state: copyState(state) })),
  };
}

function recordIssue(message: string): ZoneIssue {
  return { code: 'bake-record-invalid', message };
}

/**
 * Restore a persisted bake. Junk-tolerant about unknown keys,
 * fail-closed about everything the playback path trusts: version,
 * frame span and substeps in range, exactly one entry per frame
 * in the span, and every state revalidated against the declared
 * items. Any defect refuses the whole record — a partially
 * restored bake would scrub as if it were complete.
 */
export function deserializeSimulationBake(
  items: readonly ZoneStateItem[],
  record: unknown,
): SimulationZoneResult {
  const refuse = (issues: ZoneIssue[]): SimulationZoneResult => ({
    ok: false,
    issues,
    bake: undefined,
  });
  if (typeof record !== 'object' || record === null || Array.isArray(record)) {
    return refuse([recordIssue('Bake record is not an object.')]);
  }
  const raw = record as Record<string, unknown>;
  if (raw.version !== 1) {
    return refuse([recordIssue(`Unsupported bake record version ${JSON.stringify(raw.version)}.`)]);
  }
  if (typeof raw.inputKey !== 'string') {
    return refuse([recordIssue('Bake record inputKey is not a string.')]);
  }
  const { startFrame, endFrame, substeps } = raw;
  if (
    !Number.isInteger(startFrame) ||
    !Number.isInteger(endFrame) ||
    (endFrame as number) - (startFrame as number) + 1 < 1 ||
    (endFrame as number) - (startFrame as number) + 1 > MAX_SIMULATION_FRAMES
  ) {
    return refuse([
      recordIssue(`Bake record frame span ${String(startFrame)}..${String(endFrame)} is invalid.`),
    ]);
  }
  if (
    !Number.isInteger(substeps) ||
    (substeps as number) < 1 ||
    (substeps as number) > MAX_SIMULATION_SUBSTEPS
  ) {
    return refuse([recordIssue(`Bake record substeps ${String(substeps)} are invalid.`)]);
  }
  const span = (endFrame as number) - (startFrame as number) + 1;
  if (!Array.isArray(raw.frames) || raw.frames.length !== span) {
    return refuse([
      recordIssue(
        `Bake record must carry exactly ${span} frames, got ${Array.isArray(raw.frames) ? raw.frames.length : 'none'}.`,
      ),
    ]);
  }
  const frames = new Map<number, ZoneState>();
  for (const entry of raw.frames as unknown[]) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      return refuse([recordIssue('Bake record frame entry is not an object.')]);
    }
    const { frame, state } = entry as Record<string, unknown>;
    if (
      !Number.isInteger(frame) ||
      (frame as number) < (startFrame as number) ||
      (frame as number) > (endFrame as number) ||
      frames.has(frame as number)
    ) {
      return refuse([
        recordIssue(`Bake record frame ${String(frame)} is out of span or duplicated.`),
      ]);
    }
    if (typeof state !== 'object' || state === null || Array.isArray(state)) {
      return refuse([recordIssue(`Bake record frame ${String(frame)} state is not an object.`)]);
    }
    const issues = validateZoneState(items, state as ZoneState);
    if (issues.length > 0) return refuse(issues);
    frames.set(frame as number, copyState(state as ZoneState));
  }
  return {
    ok: true,
    issues: [],
    bake: {
      inputKey: raw.inputKey,
      startFrame: startFrame as number,
      endFrame: endFrame as number,
      substeps: substeps as number,
      frames,
    },
  };
}

/**
 * Scrub a bake at a fractional frame (subframe interpolation):
 * float/vector items lerp between the bracketing frames, int
 * items lerp then round, bool items hold the earlier frame until
 * the next. Refuses stale inputs and frames outside the bake,
 * exactly like `bakedFrame`.
 */
export function sampleBakedFrame(
  items: readonly ZoneStateItem[],
  bake: SimulationBake,
  frame: number,
  currentInputKey: string,
): { ok: boolean; issues: ZoneIssue[]; state: ZoneState | undefined } {
  if (!Number.isFinite(frame) || frame < bake.startFrame || frame > bake.endFrame) {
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
  const lower = Math.floor(frame);
  const upper = Math.min(lower + 1, bake.endFrame);
  const from = bakedFrame(bake, lower, currentInputKey);
  if (!from.ok || !from.state) return from;
  if (upper === lower || frame === lower) return from;
  const to = bakedFrame(bake, upper, currentInputKey);
  if (!to.ok || !to.state) return to;
  const fromState = from.state;
  const toState = to.state;
  const endpointIssues = [
    ...validateZoneState(items, fromState),
    ...validateZoneState(items, toState),
  ];
  if (endpointIssues.length > 0) return { ok: false, issues: endpointIssues, state: undefined };
  const t = frame - lower;
  const state: Record<string, ZoneStateValue> = {};
  for (const item of items) {
    const a = fromState[item.name] as ZoneStateValue;
    const b = toState[item.name] as ZoneStateValue;
    switch (item.type) {
      case 'float':
        state[item.name] = (a as number) + ((b as number) - (a as number)) * t;
        break;
      case 'int':
        state[item.name] = Math.round((a as number) + ((b as number) - (a as number)) * t);
        break;
      case 'bool':
        state[item.name] = a;
        break;
      case 'vector': {
        const av = a as readonly [number, number, number];
        const bv = b as readonly [number, number, number];
        state[item.name] = [
          av[0] + (bv[0] - av[0]) * t,
          av[1] + (bv[1] - av[1]) * t,
          av[2] + (bv[2] - av[2]) * t,
        ];
        break;
      }
    }
  }
  return { ok: true, issues: [], state };
}

/** One-bake memory cache: store, read/scrub, free, status readout. */
export interface SimulationBakeCache {
  bake: SimulationBake | undefined;
}

export const emptySimulationBakeCache: SimulationBakeCache = { bake: undefined };

export function storeSimulationBake(bake: SimulationBake): SimulationBakeCache {
  return { bake };
}

export function freeSimulationBake(cache: SimulationBakeCache): {
  cache: SimulationBakeCache;
  freed: boolean;
} {
  return { cache: emptySimulationBakeCache, freed: cache.bake !== undefined };
}

export function simulationBakeCacheStatus(cache: SimulationBakeCache): {
  baked: boolean;
  inputKey: string | undefined;
  startFrame: number | undefined;
  endFrame: number | undefined;
  substeps: number | undefined;
  frameCount: number;
} {
  const bake = cache.bake;
  return {
    baked: bake !== undefined,
    inputKey: bake?.inputKey,
    startFrame: bake?.startFrame,
    endFrame: bake?.endFrame,
    substeps: bake?.substeps,
    frameCount: bake?.frames.size ?? 0,
  };
}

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
