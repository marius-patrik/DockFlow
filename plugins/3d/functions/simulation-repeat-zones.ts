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

export interface RepeatZoneResult {
  ok: boolean;
  issues: ZoneIssue[];
  /** State after the last completed iteration (initial state on refusal). */
  state: ZoneState;
  iterationsRun: number;
  /** Snapshot after each completed iteration, for inspection. */
  intermediate: ZoneState[];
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
