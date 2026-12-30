import { describe, expect, test } from 'bun:test';
import { bakedFrame } from '@dockflow/plugin-3d/functions/baked-frame';
import { runSimulationZone } from '@dockflow/plugin-3d/functions/run-simulation-zone';
import {
  extendSimulationBake,
  planSimulationBakeRange,
  truncateSimulationBake,
} from '@dockflow/plugin-3d/functions/simulation-bake-range';
<<<<<<< HEAD
import {
  bakedFrame,
  runSimulationZone,
  type SimulationBake,
} from '@dockflow/plugin-3d/functions/simulation-repeat-zones';
=======
import type { SimulationBake } from '@dockflow/plugin-3d/functions/simulation-repeat-zones';
>>>>>>> origin/agent/fix-final-devtools

const items = [
  { name: 'height', type: 'float' },
  { name: 'offset', type: 'vector' },
] as const;

const step = (context: { delta: number }, state: Readonly<Record<string, unknown>>) => ({
  height: (state.height as number) + context.delta * 2,
  offset: [((state.offset as readonly number[])[0] ?? 0) + context.delta, 0, 0] as const,
});

function makeBake(): SimulationBake {
  const result = runSimulationZone({
    items,
    initial: { height: 0, offset: [0, 0, 0] },
    startFrame: 1,
    endFrame: 3,
    substeps: 2,
    inputKey: 'gravity=-9.8',
    step,
  });
  if (!result.bake) throw new Error('bake missing');
  return result.bake;
}

describe('planSimulationBakeRange', () => {
  const desired = { startFrame: 1, endFrame: 3, substeps: 2, inputKey: 'gravity=-9.8' };

  test('same range, inputs and substeps reuses the whole bake', () => {
    expect(planSimulationBakeRange(makeBake(), desired)).toEqual({
      ok: true,
      action: 'reuse',
      issues: [],
      stepFromFrame: undefined,
      reusedFrames: 3,
    });
  });

  test('a later end frame extends by resuming from the last baked frame', () => {
    expect(planSimulationBakeRange(makeBake(), { ...desired, endFrame: 6 })).toMatchObject({
      ok: true,
      action: 'extend',
      stepFromFrame: 3,
      reusedFrames: 3,
    });
  });

  test('an earlier end frame truncates, keeping the frames inside it', () => {
    expect(planSimulationBakeRange(makeBake(), { ...desired, endFrame: 2 })).toMatchObject({
      ok: true,
      action: 'truncate',
      stepFromFrame: undefined,
      reusedFrames: 2,
    });
  });

  test('missing bake, changed inputs, start frame or substeps each re-bake by name', () => {
    expect(planSimulationBakeRange(undefined, desired)).toMatchObject({
      action: 'rebake',
      stepFromFrame: 1,
      reusedFrames: 0,
    });
    expect(planSimulationBakeRange(undefined, desired).issues[0]?.code).toBe('bake-missing');
    expect(
      planSimulationBakeRange(makeBake(), { ...desired, inputKey: 'gravity=-1.6' }).issues[0]?.code,
    ).toBe('bake-input-changed');
    expect(planSimulationBakeRange(makeBake(), { ...desired, startFrame: 2 }).issues[0]?.code).toBe(
      'bake-start-frame-changed',
    );
    expect(planSimulationBakeRange(makeBake(), { ...desired, substeps: 4 }).issues[0]?.code).toBe(
      'bake-substeps-changed',
    );
  });

  test('an invalid desired range is refused, not planned', () => {
    const plan = planSimulationBakeRange(makeBake(), { ...desired, endFrame: 0 });
    expect(plan.ok).toBe(false);
    expect(plan.issues[0]?.code).toBe('frames-out-of-range');
  });
});

describe('extendSimulationBake', () => {
  test('resumes from the last frame and matches a single full bake exactly', () => {
    const extended = extendSimulationBake({
      items,
      bake: makeBake(),
      endFrame: 5,
      inputKey: 'gravity=-9.8',
      step,
    });
    expect(extended.ok).toBe(true);
    if (!extended.bake) throw new Error('extended bake missing');
    expect([...extended.bake.frames.keys()]).toEqual([1, 2, 3, 4, 5]);
    const full = runSimulationZone({
      items,
      initial: { height: 0, offset: [0, 0, 0] },
      startFrame: 1,
      endFrame: 5,
      substeps: 2,
      inputKey: 'gravity=-9.8',
      step,
    });
    if (!full.bake) throw new Error('full bake missing');
    for (let frame = 1; frame <= 5; frame++) {
      expect(extended.bake.frames.get(frame)).toEqual(full.bake.frames.get(frame));
    }
    expect(bakedFrame(extended.bake, 5, 'gravity=-9.8').state).toEqual({
      height: 8,
      offset: [4, 0, 0],
    });
  });

  test('the original bake is untouched and frames are deep copies', () => {
    const bake = makeBake();
    const extended = extendSimulationBake({
      items,
      bake,
      endFrame: 4,
      inputKey: 'gravity=-9.8',
      step,
    });
    if (!extended.bake) throw new Error('extended bake missing');
    expect(bake.endFrame).toBe(3);
    expect([...bake.frames.keys()]).toEqual([1, 2, 3]);
    const copied = extended.bake.frames.get(2)?.offset as number[];
    copied[0] = 99;
    expect(bake.frames.get(2)?.offset).toEqual([1, 0, 0]);
  });

  test('stale inputs, non-extending ends and gapped bakes refuse by name', () => {
    const bake = makeBake();
    expect(
      extendSimulationBake({ items, bake, endFrame: 5, inputKey: 'other', step }).issues[0]?.code,
    ).toBe('bake-input-changed');
    expect(
      extendSimulationBake({ items, bake, endFrame: 3, inputKey: 'gravity=-9.8', step }).issues[0]
        ?.code,
    ).toBe('bake-end-frame-out-of-range');
    const gapped: SimulationBake = {
      ...bake,
      frames: new Map([...bake.frames].filter(([frame]) => frame !== 2)),
    };
    expect(
      extendSimulationBake({ items, bake: gapped, endFrame: 5, inputKey: 'gravity=-9.8', step })
        .issues[0]?.code,
    ).toBe('bake-not-contiguous');
  });

  test('a step breaking the state shape refuses the extension whole', () => {
    const bake = makeBake();
    const result = extendSimulationBake({
      items,
      bake,
      endFrame: 5,
      inputKey: 'gravity=-9.8',
      step: () => ({ height: 'high' as unknown as number, offset: [0, 0, 0] as const }),
    });
    expect(result.ok).toBe(false);
    expect(result.issues[0]?.code).toBe('state-type-mismatch');
    expect(result.bake).toBeUndefined();
    expect(bake.endFrame).toBe(3);
  });
});

describe('truncateSimulationBake', () => {
  test('drops the tail as a deep copy, original keeps its full range', () => {
    const bake = makeBake();
    const truncated = truncateSimulationBake(bake, 2);
    expect(truncated.ok).toBe(true);
    if (!truncated.bake) throw new Error('truncated bake missing');
    expect(truncated.bake.endFrame).toBe(2);
    expect([...truncated.bake.frames.keys()]).toEqual([1, 2]);
    expect(bakedFrame(truncated.bake, 2, 'gravity=-9.8').state).toEqual({
      height: 2,
      offset: [1, 0, 0],
    });
    expect(bakedFrame(truncated.bake, 3, 'gravity=-9.8').issues[0]?.code).toBe(
      'bake-frame-missing',
    );
    expect(bake.endFrame).toBe(3);
    expect([...bake.frames.keys()]).toEqual([1, 2, 3]);
  });

  test('ends outside the baked range refuse by name', () => {
    const bake = makeBake();
    expect(truncateSimulationBake(bake, 0).issues[0]?.code).toBe('bake-end-frame-out-of-range');
    expect(truncateSimulationBake(bake, 4).issues[0]?.code).toBe('bake-end-frame-out-of-range');
    expect(truncateSimulationBake(bake, 2.5).issues[0]?.code).toBe('bake-end-frame-out-of-range');
  });

  test('truncate then extend round-trips back to the original frames', () => {
    const truncated = truncateSimulationBake(makeBake(), 2);
    if (!truncated.bake) throw new Error('truncated bake missing');
    const regrown = extendSimulationBake({
      items,
      bake: truncated.bake,
      endFrame: 3,
      inputKey: 'gravity=-9.8',
      step,
    });
    if (!regrown.bake) throw new Error('regrown bake missing');
    expect(regrown.bake.frames.get(3)).toEqual(makeBake().frames.get(3));
  });
});
