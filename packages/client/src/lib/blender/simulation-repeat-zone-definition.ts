/**
 * Geometry Nodes simulation + repeat zone *definitions* (Blender
 * parity §9, PLAN 67): the input/output node-pair layer above the
 * pure engine in `simulation-repeat-zones.ts`.
 *
 * In Blender a zone is two nodes — Simulation/Repeat Input and its
 * paired Output — and the state items declared on both must agree:
 * adding an item on one side mirrors it on the other, so a saved
 * graph whose two sides disagree (item missing on one side, same
 * name with a different type) is corrupt and must be refused by
 * name, never silently reconciled. This module reconciles a pair
 * into one canonical item list (input-side order), builds the
 * initial state from per-item defaults, and turns the pair plus
 * its settings (repeat iterations; simulation frame range,
 * substeps, fps and the Skip socket) into a validated plan the
 * evaluator can hand straight to `runRepeatZone` /
 * `runSimulationZone`. Skip mirrors Blender: with Skip on, the
 * initial state passes through unchanged for every frame instead
 * of stepping. Fail-closed throughout; any issue means no plan.
 */

import {
  MAX_REPEAT_ITERATIONS,
  MAX_SIMULATION_FRAMES,
  MAX_SIMULATION_SUBSTEPS,
  type RepeatZoneResult,
  runRepeatZone,
  runSimulationZone,
  type SimulationBake,
  type SimulationStepContext,
  type SimulationZoneResult,
  validateZoneState,
  type ZoneState,
  type ZoneStateItem,
  type ZoneStateType,
  type ZoneStateValue,
} from './simulation-repeat-zones';

export type ZoneNodeKind =
  'simulation-input' | 'simulation-output' | 'repeat-input' | 'repeat-output';

export interface ZoneDefinitionItem extends ZoneStateItem {
  /** Value the state starts at; the type's zero value when absent. */
  defaultValue?: ZoneStateValue;
}

export interface ZoneNodeDefinition {
  nodeId: string;
  kind: ZoneNodeKind;
  /** Id of the paired node, when the graph records the pairing. */
  pairedNodeId?: string;
  items: readonly ZoneDefinitionItem[];
}

export interface ZoneDefinitionIssue {
  code:
    | 'zone-kind-mismatch'
    | 'zone-pair-mismatch'
    | 'zone-item-name-blank'
    | 'zone-item-duplicate'
    | 'zone-item-missing-on-output'
    | 'zone-item-missing-on-input'
    | 'zone-item-type-mismatch'
    | 'zone-default-type-mismatch'
    | 'zone-setting-out-of-range';
  message: string;
}

export function defaultValueForZoneType(type: ZoneStateType): ZoneStateValue {
  switch (type) {
    case 'float':
    case 'int':
      return 0;
    case 'bool':
      return false;
    case 'vector':
      return [0, 0, 0];
  }
}

function checkItems(
  node: ZoneNodeDefinition,
  issues: ZoneDefinitionIssue[],
): Map<string, ZoneDefinitionItem> {
  const byName = new Map<string, ZoneDefinitionItem>();
  for (const item of node.items) {
    if (item.name.trim() === '') {
      issues.push({
        code: 'zone-item-name-blank',
        message: `Zone node "${node.nodeId}" declares a state item with a blank name.`,
      });
      continue;
    }
    if (byName.has(item.name)) {
      issues.push({
        code: 'zone-item-duplicate',
        message: `Zone node "${node.nodeId}" declares state item "${item.name}" more than once.`,
      });
      continue;
    }
    byName.set(item.name, item);
    if (
      item.defaultValue !== undefined &&
      validateZoneState([item], { [item.name]: item.defaultValue }).length > 0
    ) {
      issues.push({
        code: 'zone-default-type-mismatch',
        message: `State item "${item.name}" is declared ${item.type} but its default is ${JSON.stringify(item.defaultValue)}.`,
      });
    }
  }
  return byName;
}

export interface ReconciledZone {
  ok: boolean;
  issues: ZoneDefinitionIssue[];
  /** Canonical items in input-side order; empty when refused. */
  items: ZoneDefinitionItem[];
  /** Initial state from item defaults; empty when refused. */
  initial: ZoneState;
}

/**
 * Reconcile an Input/Output node pair into one canonical item list
 * plus its initial state. The two sides must be the same zone kind,
 * point at each other when pairing is recorded, and declare exactly
 * the same items with the same types (order may differ; the input
 * side's order wins). Defaults come from the input side, falling
 * back to the output side's, then the type's zero value.
 */
export function reconcileZonePair(
  input: ZoneNodeDefinition,
  output: ZoneNodeDefinition,
): ReconciledZone {
  const issues: ZoneDefinitionIssue[] = [];
  const expectedOutput: ZoneNodeKind =
    input.kind === 'simulation-input' ? 'simulation-output' : 'repeat-output';
  if (!input.kind.endsWith('-input') || output.kind !== expectedOutput) {
    issues.push({
      code: 'zone-kind-mismatch',
      message: `Zone pair must be ${expectedOutput.replace('-output', '-input')} + ${expectedOutput}, got ${input.kind} + ${output.kind}.`,
    });
  }
  if (
    input.nodeId === output.nodeId ||
    (input.pairedNodeId !== undefined && input.pairedNodeId !== output.nodeId) ||
    (output.pairedNodeId !== undefined && output.pairedNodeId !== input.nodeId)
  ) {
    issues.push({
      code: 'zone-pair-mismatch',
      message: `Zone nodes "${input.nodeId}" and "${output.nodeId}" do not record each other as their pair.`,
    });
  }
  const inputItems = checkItems(input, issues);
  const outputItems = checkItems(output, issues);
  for (const [name, item] of inputItems) {
    const counterpart = outputItems.get(name);
    if (counterpart === undefined) {
      issues.push({
        code: 'zone-item-missing-on-output',
        message: `State item "${name}" is declared on the zone input but not on its output.`,
      });
    } else if (counterpart.type !== item.type) {
      issues.push({
        code: 'zone-item-type-mismatch',
        message: `State item "${name}" is ${item.type} on the zone input but ${counterpart.type} on its output.`,
      });
    }
  }
  for (const name of outputItems.keys()) {
    if (!inputItems.has(name)) {
      issues.push({
        code: 'zone-item-missing-on-input',
        message: `State item "${name}" is declared on the zone output but not on its input.`,
      });
    }
  }
  if (issues.length > 0) {
    return { ok: false, issues, items: [], initial: {} };
  }
  const items: ZoneDefinitionItem[] = [...inputItems.values()].map((item) => {
    const defaultValue = item.defaultValue ?? outputItems.get(item.name)?.defaultValue;
    return defaultValue === undefined ? { ...item } : { ...item, defaultValue };
  });
  const initial: Record<string, ZoneStateValue> = {};
  for (const item of items) {
    const value = item.defaultValue ?? defaultValueForZoneType(item.type);
    initial[item.name] = Array.isArray(value) ? [value[0], value[1], value[2]] : value;
  }
  return { ok: true, issues: [], items, initial };
}

function settingIssue(message: string): ZoneDefinitionIssue {
  return { code: 'zone-setting-out-of-range', message };
}

export interface RepeatZonePlan {
  items: ZoneDefinitionItem[];
  initial: ZoneState;
  iterations: number;
}

export function planRepeatZone(
  input: ZoneNodeDefinition,
  output: ZoneNodeDefinition,
  settings: { iterations: number },
): { ok: boolean; issues: ZoneDefinitionIssue[]; plan: RepeatZonePlan | undefined } {
  const reconciled = reconcileZonePair(input, output);
  const issues = [...reconciled.issues];
  if (input.kind !== 'repeat-input') {
    issues.push(settingIssue(`Repeat plan needs a repeat zone, got ${input.kind}.`));
  }
  if (
    !Number.isInteger(settings.iterations) ||
    settings.iterations < 0 ||
    settings.iterations > MAX_REPEAT_ITERATIONS
  ) {
    issues.push(
      settingIssue(
        `Repeat iterations must be an integer in [0, ${MAX_REPEAT_ITERATIONS}], got ${settings.iterations}.`,
      ),
    );
  }
  if (issues.length > 0) return { ok: false, issues, plan: undefined };
  return {
    ok: true,
    issues: [],
    plan: { items: reconciled.items, initial: reconciled.initial, iterations: settings.iterations },
  };
}

export interface SimulationZonePlan {
  items: ZoneDefinitionItem[];
  initial: ZoneState;
  startFrame: number;
  endFrame: number;
  substeps: number;
  fps: number;
  /** Blender's Skip socket: pass the initial state through unstepped. */
  skip: boolean;
}

export const MAX_SIMULATION_FPS = 1_000;

export function planSimulationZone(
  input: ZoneNodeDefinition,
  output: ZoneNodeDefinition,
  settings: {
    startFrame: number;
    endFrame: number;
    substeps: number;
    fps: number;
    skip?: boolean;
  },
): { ok: boolean; issues: ZoneDefinitionIssue[]; plan: SimulationZonePlan | undefined } {
  const reconciled = reconcileZonePair(input, output);
  const issues = [...reconciled.issues];
  if (input.kind !== 'simulation-input') {
    issues.push(settingIssue(`Simulation plan needs a simulation zone, got ${input.kind}.`));
  }
  const frameCount = settings.endFrame - settings.startFrame + 1;
  if (
    !Number.isInteger(settings.startFrame) ||
    !Number.isInteger(settings.endFrame) ||
    frameCount < 1 ||
    frameCount > MAX_SIMULATION_FRAMES
  ) {
    issues.push(
      settingIssue(
        `Simulation frames must span 1..${MAX_SIMULATION_FRAMES} frames, got ${settings.startFrame}..${settings.endFrame}.`,
      ),
    );
  }
  if (
    !Number.isInteger(settings.substeps) ||
    settings.substeps < 1 ||
    settings.substeps > MAX_SIMULATION_SUBSTEPS
  ) {
    issues.push(
      settingIssue(
        `Simulation substeps must be an integer in [1, ${MAX_SIMULATION_SUBSTEPS}], got ${settings.substeps}.`,
      ),
    );
  }
  if (!Number.isFinite(settings.fps) || settings.fps <= 0 || settings.fps > MAX_SIMULATION_FPS) {
    issues.push(
      settingIssue(`Simulation fps must be in (0, ${MAX_SIMULATION_FPS}], got ${settings.fps}.`),
    );
  }
  if (issues.length > 0) return { ok: false, issues, plan: undefined };
  return {
    ok: true,
    issues: [],
    plan: {
      items: reconciled.items,
      initial: reconciled.initial,
      startFrame: settings.startFrame,
      endFrame: settings.endFrame,
      substeps: settings.substeps,
      fps: settings.fps,
      skip: settings.skip ?? false,
    },
  };
}

/** Seconds one substep advances: Blender's Delta Time output. */
export function simulationDeltaTimeSeconds(plan: SimulationZonePlan): number {
  return 1 / (plan.fps * plan.substeps);
}

export function runPlannedRepeatZone(
  plan: RepeatZonePlan,
  step: (iteration: number, state: ZoneState) => ZoneState,
): RepeatZoneResult {
  return runRepeatZone({
    items: plan.items,
    initial: plan.initial,
    iterations: plan.iterations,
    step,
  });
}

/**
 * Run a planned simulation. With Skip on the step function is never
 * called and every baked frame holds the initial state, exactly as
 * Blender passes the zone through; the bake stays input-keyed so
 * stale reads are still refused.
 */
export function runPlannedSimulationZone(
  plan: SimulationZonePlan,
  inputKey: string,
  step: (context: SimulationStepContext, state: ZoneState) => ZoneState,
): SimulationZoneResult {
  if (!plan.skip) {
    return runSimulationZone({
      items: plan.items,
      initial: plan.initial,
      startFrame: plan.startFrame,
      endFrame: plan.endFrame,
      substeps: plan.substeps,
      inputKey,
      step,
    });
  }
  const frames = new Map<number, ZoneState>();
  for (let frame = plan.startFrame; frame <= plan.endFrame; frame++) {
    const copy: Record<string, ZoneStateValue> = {};
    for (const [name, value] of Object.entries(plan.initial)) {
      copy[name] = Array.isArray(value) ? [value[0], value[1], value[2]] : value;
    }
    frames.set(frame, copy);
  }
  const bake: SimulationBake = {
    inputKey,
    startFrame: plan.startFrame,
    endFrame: plan.endFrame,
    substeps: plan.substeps,
    frames,
  };
  return { ok: true, issues: [], bake };
}
