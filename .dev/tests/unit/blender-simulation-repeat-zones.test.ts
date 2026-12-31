import { describe, expect, test } from 'bun:test';
import { bakedFrame } from '@dockflow/plugin-3d/functions/baked-frame';
import { runRepeatZone } from '@dockflow/plugin-3d/functions/run-repeat-zone';
import { runSimulationZone } from '@dockflow/plugin-3d/functions/run-simulation-zone';
import {
  deserializeSimulationBake,
  emptySimulationBakeCache,
  freeSimulationBake,
  readCachedFrame,
  sampleBakedFrame,
  serializeSimulationBake,
  simulationBakeCacheStatus,
  storeSimulationBake,
} from '@dockflow/plugin-3d/functions/simulation-repeat-zones';
import { validateZoneState } from '@dockflow/plugin-3d/functions/validate-zone-state';

const items = [
  { name: 'count', type: 'int' },
  { name: 'offset', type: 'vector' },
  { name: 'done', type: 'bool' },
] as const;

describe('validateZoneState', () => {
  test('accepts a state matching the declared items exactly', () => {
    expect(validateZoneState(items, { count: 1, offset: [0, 1, 2], done: false })).toEqual([]);
  });

  test('names missing, unknown, mistyped and duplicate items', () => {
    const issues = validateZoneState([...items, { name: 'count', type: 'int' }], {
      count: 1.5,
      offset: [0, 1, 2],
      extra: 3,
    });
    expect(issues.map((issue) => issue.code)).toEqual([
      'state-type-mismatch',
      'missing-state-item',
      'duplicate-state-item',
      'state-type-mismatch',
      'unknown-state-item',
    ]);
  });
});

describe('runRepeatZone', () => {
  test('threads state through iterations and snapshots each one', () => {
    const result = runRepeatZone({
      items,
      initial: { count: 0, offset: [0, 0, 0], done: false },
      iterations: 3,
      step: (iteration, state) => ({
        count: (state.count as number) + 1,
        offset: [iteration, 0, 0],
        done: iteration === 2,
      }),
    });
    expect(result.ok).toBe(true);
    expect(result.iterationsRun).toBe(3);
    expect(result.state).toEqual({ count: 3, offset: [2, 0, 0], done: true });
    expect(result.intermediate.map((state) => state.count)).toEqual([1, 2, 3]);
  });

  test('zero iterations returns the initial state untouched', () => {
    const result = runRepeatZone({
      items,
      initial: { count: 7, offset: [1, 2, 3], done: true },
      iterations: 0,
      step: () => {
        throw new Error('must not run');
      },
    });
    expect(result).toMatchObject({ ok: true, iterationsRun: 0, intermediate: [] });
    expect(result.state.count).toBe(7);
  });

  test('a step that retypes state stops the zone with snapshots kept', () => {
    const result = runRepeatZone({
      items,
      initial: { count: 0, offset: [0, 0, 0], done: false },
      iterations: 5,
      step: (iteration, state) =>
        iteration === 1
          ? // Deliberately mistyped at runtime: the zone must refuse it by name.
            { count: 'two' as unknown as number, offset: [0, 0, 0], done: false }
          : { count: (state.count as number) + 1, offset: [0, 0, 0], done: false },
    });
    expect(result.ok).toBe(false);
    expect(result.issues.map((issue) => issue.code)).toEqual(['state-type-mismatch']);
    expect(result.iterationsRun).toBe(1);
    expect(result.intermediate).toHaveLength(1);
    expect(result.state.count).toBe(1);
  });

  test('iteration counts outside the cap are refused by name', () => {
    const result = runRepeatZone({
      items,
      initial: { count: 0, offset: [0, 0, 0], done: false },
      iterations: 10_001,
      step: (_iteration, state) => state,
    });
    expect(result.ok).toBe(false);
    expect(result.issues[0]?.code).toBe('iterations-out-of-range');
  });
});

describe('runSimulationZone + bakedFrame', () => {
  const simulate = () =>
    runSimulationZone({
      items: [{ name: 'height', type: 'float' }],
      initial: { height: 0 },
      startFrame: 1,
      endFrame: 4,
      substeps: 2,
      inputKey: 'gravity=-9.8',
      step: (context, state) => ({
        height: (state.height as number) + context.delta,
      }),
    });

  test('bakes every frame, substeps advancing by delta each', () => {
    const result = simulate();
    expect(result.ok).toBe(true);
    const bake = result.bake;
    if (!bake) throw new Error('bake missing');
    expect([...bake.frames.keys()]).toEqual([1, 2, 3, 4]);
    expect(bake.frames.get(1)?.height).toBe(0);
    expect(bake.frames.get(4)?.height).toBe(3);
    expect(bakedFrame(bake, 3, 'gravity=-9.8')).toMatchObject({
      ok: true,
      state: { height: 2 },
    });
  });

  test('changed inputs and out-of-range frames refuse stale reads', () => {
    const bake = simulate().bake;
    if (!bake) throw new Error('bake missing');
    expect(bakedFrame(bake, 2, 'gravity=-1.6').issues[0]?.code).toBe('bake-input-changed');
    expect(bakedFrame(bake, 99, 'gravity=-9.8').issues[0]?.code).toBe('bake-frame-missing');
  });

  test('bad frame spans and substeps are refused by name', () => {
    const base = {
      items: [{ name: 'height', type: 'float' }] as const,
      initial: { height: 0 },
      inputKey: 'k',
      step: (_context: { frame: number }, state: Readonly<Record<string, unknown>>) =>
        state as { height: number },
    };
    expect(
      runSimulationZone({ ...base, startFrame: 5, endFrame: 4, substeps: 1 }).issues[0]?.code,
    ).toBe('frames-out-of-range');
    expect(
      runSimulationZone({ ...base, startFrame: 1, endFrame: 4, substeps: 0 }).issues[0]?.code,
    ).toBe('substeps-out-of-range');
  });
});

describe('bake persistence, scrubbing and cache', () => {
  const bakeItems = [
    { name: 'height', type: 'float' },
    { name: 'count', type: 'int' },
    { name: 'done', type: 'bool' },
    { name: 'offset', type: 'vector' },
  ] as const;
  const makeBake = () => {
    const result = runSimulationZone({
      items: bakeItems,
      initial: { height: 0, count: 0, done: false, offset: [0, 0, 0] },
      startFrame: 1,
      endFrame: 3,
      substeps: 1,
      inputKey: 'gravity=-9.8',
      step: (context, state) => ({
        height: (state.height as number) + 2,
        count: (state.count as number) + 1,
        done: context.frame === 3,
        offset: [((state.offset as readonly number[])[0] ?? 0) + 4, 0, 0],
      }),
    });
    if (!result.bake) throw new Error('bake missing');
    return result.bake;
  };

  test('serialize → JSON → deserialize round-trips every frame', () => {
    const record = serializeSimulationBake(makeBake());
    expect(record.version).toBe(1);
    expect(record.frames.map((entry) => entry.frame)).toEqual([1, 2, 3]);
    const restored = deserializeSimulationBake(
      bakeItems,
      JSON.parse(JSON.stringify(record)) as unknown,
    );
    expect(restored.ok).toBe(true);
    if (!restored.bake) throw new Error('restored bake missing');
    expect(bakedFrame(restored.bake, 3, 'gravity=-9.8').state).toEqual({
      height: 4,
      count: 2,
      done: true,
      offset: [8, 0, 0],
    });
    expect(bakedFrame(restored.bake, 3, 'gravity=-1.6').issues[0]?.code).toBe('bake-input-changed');
  });

  test('deserialize refuses incomplete, duplicated and mistyped records whole', () => {
    const record = serializeSimulationBake(makeBake());
    const missing = { ...record, frames: record.frames.slice(0, 2) };
    expect(deserializeSimulationBake(bakeItems, missing).issues[0]?.code).toBe(
      'bake-record-invalid',
    );
    const duplicated = {
      ...record,
      frames: [record.frames[0], record.frames[0], record.frames[2]],
    };
    expect(deserializeSimulationBake(bakeItems, duplicated).issues[0]?.code).toBe(
      'bake-record-invalid',
    );
    const mistyped = JSON.parse(JSON.stringify(record)) as typeof record;
    const mistypedFrame = mistyped.frames[1];
    if (!mistypedFrame) throw new Error('frame missing');
    (mistypedFrame.state as Record<string, unknown>).count = 1.5;
    expect(deserializeSimulationBake(bakeItems, mistyped).issues[0]?.code).toBe(
      'state-type-mismatch',
    );
    expect(deserializeSimulationBake(bakeItems, { ...record, version: 2 }).issues[0]?.code).toBe(
      'bake-record-invalid',
    );
    expect(deserializeSimulationBake(bakeItems, 'junk').issues[0]?.code).toBe(
      'bake-record-invalid',
    );
  });

  test('subframe scrub lerps float/vector, rounds int, holds bool', () => {
    const bake = makeBake();
    expect(sampleBakedFrame(bakeItems, bake, 2.5, 'gravity=-9.8').state).toEqual({
      height: 3,
      count: 2,
      done: false,
      offset: [6, 0, 0],
    });
    expect(sampleBakedFrame(bakeItems, bake, 1, 'gravity=-9.8').state?.height).toBe(0);
    expect(sampleBakedFrame(bakeItems, bake, 3, 'gravity=-9.8').state?.done).toBe(true);
    expect(sampleBakedFrame(bakeItems, bake, 3.5, 'gravity=-9.8').issues[0]?.code).toBe(
      'bake-frame-missing',
    );
    expect(sampleBakedFrame(bakeItems, bake, 2.5, 'other').issues[0]?.code).toBe(
      'bake-input-changed',
    );
  });

  test('cache stores, reads, reports status and frees', () => {
    expect(readCachedFrame(emptySimulationBakeCache, 1, 'k').issues[0]?.code).toBe(
      'bake-cache-empty',
    );
    const cache = storeSimulationBake(makeBake());
    expect(simulationBakeCacheStatus(cache)).toEqual({
      baked: true,
      inputKey: 'gravity=-9.8',
      startFrame: 1,
      endFrame: 3,
      substeps: 1,
      frameCount: 3,
    });
    expect(readCachedFrame(cache, 2, 'gravity=-9.8').state?.height).toBe(2);
    const freed = freeSimulationBake(cache);
    expect(freed.freed).toBe(true);
    expect(simulationBakeCacheStatus(freed.cache)).toMatchObject({ baked: false, frameCount: 0 });
    expect(freeSimulationBake(freed.cache).freed).toBe(false);
  });
});
