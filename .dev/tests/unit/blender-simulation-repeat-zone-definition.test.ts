import { describe, expect, test } from 'bun:test';
import { bakedFrame } from '@dockflow/plugin-3d/functions/baked-frame';
import {
  defaultValueForZoneType,
  planRepeatZone,
  planSimulationZone,
  reconcileZonePair,
  runPlannedRepeatZone,
  runPlannedSimulationZone,
  simulationDeltaTimeSeconds,
  type ZoneNodeDefinition,
} from '@dockflow/plugin-3d/functions/simulation-repeat-zone-definition';
<<<<<<< HEAD
import { bakedFrame } from '@dockflow/plugin-3d/functions/simulation-repeat-zones';
=======
>>>>>>> origin/agent/fix-final-devtools

const simInput: ZoneNodeDefinition = {
  nodeId: 'sim-in',
  kind: 'simulation-input',
  pairedNodeId: 'sim-out',
  items: [
    { name: 'height', type: 'float', defaultValue: 1.5 },
    { name: 'velocity', type: 'vector' },
    { name: 'landed', type: 'bool' },
  ],
};
// Output side declares the same items in a different order, with a
// default only the output carries for `landed`.
const simOutput: ZoneNodeDefinition = {
  nodeId: 'sim-out',
  kind: 'simulation-output',
  pairedNodeId: 'sim-in',
  items: [
    { name: 'landed', type: 'bool', defaultValue: true },
    { name: 'height', type: 'float' },
    { name: 'velocity', type: 'vector', defaultValue: [9, 9, 9] },
  ],
};

describe('reconcileZonePair', () => {
  test('canonical order is the input side; defaults fall back input -> output -> zero', () => {
    const result = reconcileZonePair(simInput, simOutput);
    expect(result.ok).toBe(true);
    expect(result.items.map((item) => item.name)).toEqual(['height', 'velocity', 'landed']);
    expect(result.initial).toEqual({ height: 1.5, velocity: [9, 9, 9], landed: true });
  });

  test('zero defaults per type', () => {
    expect(defaultValueForZoneType('float')).toBe(0);
    expect(defaultValueForZoneType('int')).toBe(0);
    expect(defaultValueForZoneType('bool')).toBe(false);
    expect(defaultValueForZoneType('vector')).toEqual([0, 0, 0]);
  });

  test('disagreeing sides are refused by name, with no partial items', () => {
    const result = reconcileZonePair(simInput, {
      nodeId: 'sim-out',
      kind: 'simulation-output',
      pairedNodeId: 'someone-else',
      items: [
        { name: 'height', type: 'int' },
        { name: 'extra', type: 'float' },
      ],
    });
    expect(result.ok).toBe(false);
    expect(result.items).toEqual([]);
    expect(result.issues.map((issue) => issue.code)).toEqual([
      'zone-pair-mismatch',
      'zone-item-type-mismatch',
      'zone-item-missing-on-output',
      'zone-item-missing-on-output',
      'zone-item-missing-on-input',
    ]);
  });

  test('blank, duplicate and mistyped-default items are named', () => {
    const bad: ZoneNodeDefinition = {
      nodeId: 'rep-in',
      kind: 'repeat-input',
      items: [
        { name: '  ', type: 'float' },
        { name: 'count', type: 'int', defaultValue: 1.5 },
        { name: 'count', type: 'int' },
      ],
    };
    const result = reconcileZonePair(bad, {
      nodeId: 'rep-out',
      kind: 'repeat-output',
      items: [{ name: 'count', type: 'int' }],
    });
    expect(result.issues.map((issue) => issue.code)).toEqual([
      'zone-item-name-blank',
      'zone-default-type-mismatch',
      'zone-item-duplicate',
    ]);
  });

  test('a repeat input paired with a simulation output is a kind mismatch', () => {
    const result = reconcileZonePair(
      { nodeId: 'a', kind: 'repeat-input', items: [] },
      { nodeId: 'b', kind: 'simulation-output', items: [] },
    );
    expect(result.issues.map((issue) => issue.code)).toEqual(['zone-kind-mismatch']);
  });
});

describe('zone plans', () => {
  test('repeat plan runs through the engine from reconciled defaults', () => {
    const planned = planRepeatZone(
      {
        nodeId: 'rep-in',
        kind: 'repeat-input',
        pairedNodeId: 'rep-out',
        items: [{ name: 'count', type: 'int', defaultValue: 10 }],
      },
      {
        nodeId: 'rep-out',
        kind: 'repeat-output',
        pairedNodeId: 'rep-in',
        items: [{ name: 'count', type: 'int' }],
      },
      { iterations: 3 },
    );
    expect(planned.ok).toBe(true);
    if (!planned.plan) throw new Error('plan missing');
    const result = runPlannedRepeatZone(planned.plan, (_iteration, state) => ({
      count: (state.count as number) + 2,
    }));
    expect(result.state).toEqual({ count: 16 });
    expect(result.intermediate.map((state) => state.count)).toEqual([12, 14, 16]);
  });

  test('out-of-range settings and wrong-kind plans are refused by name', () => {
    expect(
      planRepeatZone(simInput, simOutput, { iterations: 3 }).issues.map((i) => i.code),
    ).toEqual(['zone-setting-out-of-range']);
    const repeatIn: ZoneNodeDefinition = { nodeId: 'r', kind: 'repeat-input', items: [] };
    const repeatOut: ZoneNodeDefinition = { nodeId: 'r2', kind: 'repeat-output', items: [] };
    expect(planRepeatZone(repeatIn, repeatOut, { iterations: -1 }).issues[0]?.code).toBe(
      'zone-setting-out-of-range',
    );
    expect(
      planSimulationZone(simInput, simOutput, {
        startFrame: 1,
        endFrame: 10,
        substeps: 2,
        fps: 0,
      }).issues.map((i) => i.code),
    ).toEqual(['zone-setting-out-of-range']);
  });

  test('simulation plan: delta time, stepping, and Skip pass-through', () => {
    const planned = planSimulationZone(simInput, simOutput, {
      startFrame: 1,
      endFrame: 3,
      substeps: 2,
      fps: 24,
    });
    expect(planned.ok).toBe(true);
    if (!planned.plan) throw new Error('plan missing');
    expect(simulationDeltaTimeSeconds(planned.plan)).toBeCloseTo(1 / 48);
    const stepped = runPlannedSimulationZone(planned.plan, 'k1', (context, state) => ({
      height: (state.height as number) + context.delta,
      velocity: state.velocity as readonly [number, number, number],
      landed: state.landed as boolean,
    }));
    expect(stepped.ok).toBe(true);
    if (!stepped.bake) throw new Error('bake missing');
    expect(stepped.bake.frames.get(3)?.height).toBe(3.5);

    const skipped = planSimulationZone(simInput, simOutput, {
      startFrame: 1,
      endFrame: 3,
      substeps: 2,
      fps: 24,
      skip: true,
    });
    if (!skipped.plan) throw new Error('skip plan missing');
    const result = runPlannedSimulationZone(skipped.plan, 'k1', () => {
      throw new Error('Skip must not step');
    });
    expect(result.ok).toBe(true);
    if (!result.bake) throw new Error('bake missing');
    expect([...result.bake.frames.keys()]).toEqual([1, 2, 3]);
    expect(bakedFrame(result.bake, 3, 'k1').state).toEqual({
      height: 1.5,
      velocity: [9, 9, 9],
      landed: true,
    });
    // Skipped bakes are still input-keyed: stale reads refuse.
    expect(bakedFrame(result.bake, 3, 'changed').issues[0]?.code).toBe('bake-input-changed');
    // Frames are independent copies, not aliases of the plan state.
    (result.bake.frames.get(1) as { height: number }).height = 99;
    expect(result.bake.frames.get(2)?.height).toBe(1.5);
    expect(skipped.plan.initial.height).toBe(1.5);
  });
});
