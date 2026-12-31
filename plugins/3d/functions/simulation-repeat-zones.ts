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
export { bakedFrame } from './baked-frame';
export { runRepeatZone } from './run-repeat-zone';
export { runSimulationZone } from './run-simulation-zone';
export { validateZoneState } from './validate-zone-state';

/** Plain-JSON form of a bake, for disk/memory cache persistence. */
export interface SimulationBakeRecord {
  version: 1;
  inputKey: string;
  startFrame: number;
  endFrame: number;
  substeps: number;
  frames: { frame: number; state: Record<string, ZoneStateValue> }[];
}

/** One-bake memory cache: store, read/scrub, free, status readout. */
export interface SimulationBakeCache {
  bake: SimulationBake | undefined;
}
export { deserializeSimulationBake } from './deserialize-simulation-bake';
export { emptySimulationBakeCache } from './empty-simulation-bake-cache';
export { freeSimulationBake } from './free-simulation-bake';
export { readCachedFrame } from './read-cached-frame';
export { sampleBakedFrame } from './sample-baked-frame';
export { serializeSimulationBake } from './serialize-simulation-bake';
export { simulationBakeCacheStatus } from './simulation-bake-cache-status';
export { storeSimulationBake } from './store-simulation-bake';
