import { describe, expect, test } from 'bun:test';
import { evaluateAssembly } from '../../../packages/client/src/lib/cad/assembly';
import {
  applyMotionStudy,
  type MotionStudy,
  motionFrameTimes,
  motionStudyCatalogue,
  resolveMotionPlayback,
  sampleMotionStudy,
  validateMotionStudy,
} from '../../../packages/client/src/lib/cad/motion-study';
import type { CadDesign } from '../../../packages/client/src/lib/cad-types';

function design(): CadDesign {
  return {
    version: 1,
    units: 'mm',
    features: [],
    componentDefinitions: [
      { id: 'plate', name: 'Plate', features: [] },
      { id: 'arm', name: 'Arm', features: [] },
    ],
    components: [
      {
        id: 'base',
        name: 'Base',
        definitionId: 'plate',
        transform: { translation: [0, 0, 0], rotation: [0, 0, 0] },
        grounded: true,
      },
      {
        id: 'arm-1',
        name: 'Arm:1',
        definitionId: 'arm',
        parentId: 'base',
        transform: { translation: [20, 0, 0], rotation: [0, 0, 0] },
      },
      {
        id: 'arm-2',
        name: 'Arm:2',
        definitionId: 'arm',
        parentId: 'base',
        transform: { translation: [40, 0, 0], rotation: [0, 0, 0] },
      },
    ],
    joints: [
      {
        id: 'hinge',
        name: 'Hinge',
        type: 'revolute',
        parentInstanceId: 'base',
        childInstanceId: 'arm-1',
        origin: [0, 0, 0],
        axis: [0, 0, 1],
        offset: { translation: [20, 0, 0], rotation: [0, 0, 0] },
        values: [0, 0, 0],
        limits: [{ min: -45, max: 120, rest: 0 }],
      },
      {
        id: 'slide',
        name: 'Slide',
        type: 'slider',
        parentInstanceId: 'base',
        childInstanceId: 'arm-2',
        origin: [0, 0, 0],
        axis: [1, 0, 0],
        offset: { translation: [40, 0, 0], rotation: [0, 0, 0] },
        values: [0, 0, 0],
        limits: [{ min: 0, max: 30, rest: 0 }],
      },
    ],
  };
}

const study: MotionStudy = {
  id: 'study-1',
  name: 'Open and extend',
  tracks: [
    {
      jointId: 'hinge',
      keyframes: [
        { timeSec: 0, values: [0, 0, 0], easing: 'ease-in-out' },
        { timeSec: 2, values: [90, 0, 0] },
        { timeSec: 4, values: [90, 0, 0] },
      ],
    },
    {
      jointId: 'slide',
      keyframes: [
        { timeSec: 1, values: [0, 0, 0] },
        { timeSec: 3, values: [20, 0, 0] },
      ],
    },
  ],
};

describe('cad motion study (row 39)', () => {
  test('catalogue lists loop modes, easings and joint channels', () => {
    const catalogue = motionStudyCatalogue();
    expect(catalogue.loopModes).toEqual(['once', 'loop', 'ping-pong']);
    expect(catalogue.easings).toContain('ease-in-out');
    expect(catalogue.jointChannels.revolute).toBe(1);
    expect(catalogue.jointChannels.rigid).toBe(0);
  });

  test('valid study derives duration from the last keyframe', () => {
    const out = validateMotionStudy(design(), study);
    expect(out.ok).toBe(true);
    expect(out.durationSec).toBe(4);
    expect(out.refusals).toEqual([]);
  });

  test('sampling interpolates with easing and holds outside a track', () => {
    const mid = sampleMotionStudy(design(), study, 1);
    expect(mid.ok).toBe(true);
    // ease-in-out midpoint of 0 -> 90 over 0..2s is exactly half.
    expect(mid.values.hinge).toEqual([45, 0, 0]);
    // Slide track starts at 1s: held at its first keyframe.
    expect(mid.values.slide).toEqual([0, 0, 0]);
    const later = sampleMotionStudy(design(), study, 2);
    expect(later.values.hinge).toEqual([90, 0, 0]);
    expect(later.values.slide).toEqual([10, 0, 0]);
    const end = sampleMotionStudy(design(), study, 4);
    expect(end.values.slide).toEqual([20, 0, 0]);
    const clamped = sampleMotionStudy(design(), study, 99);
    expect(clamped.timeSec).toBe(4);
    expect(clamped.warnings[0]).toContain('clamped');
  });

  test('applying poses the design without mutating the input', () => {
    const input = design();
    const out = applyMotionStudy(input, study, 2);
    expect(out.ok).toBe(true);
    expect(out.document?.joints?.find((joint) => joint.id === 'hinge')?.values).toEqual([90, 0, 0]);
    expect(input.joints?.find((joint) => joint.id === 'hinge')?.values).toEqual([0, 0, 0]);
    const evaluation = evaluateAssembly(out.document as CadDesign);
    expect(evaluation.joints.find((entry) => entry.joint.id === 'hinge')?.values).toEqual([
      90, 0, 0,
    ]);
    expect(evaluation.diagnostics).toEqual([]);
  });

  test('playback resolves once, loop and ping-pong with speed', () => {
    const once = resolveMotionPlayback({ durationSec: 4, elapsedSec: 3, speed: 2 });
    expect(once.timeSec).toBe(4);
    expect(once.finished).toBe(true);
    const loop = resolveMotionPlayback({ durationSec: 4, elapsedSec: 9, loop: 'loop' });
    expect(loop.timeSec).toBe(1);
    expect(loop.cycle).toBe(2);
    expect(loop.finished).toBe(false);
    const wrap = resolveMotionPlayback({ durationSec: 4, elapsedSec: 8, loop: 'loop' });
    expect(wrap.timeSec).toBe(0);
    expect(wrap.cycle).toBe(2);
    const pong = resolveMotionPlayback({ durationSec: 4, elapsedSec: 5, loop: 'ping-pong' });
    expect(pong.timeSec).toBe(3);
    expect(pong.direction).toBe(-1);
    const pongCycle = resolveMotionPlayback({
      durationSec: 4,
      elapsedSec: 9,
      speed: 0.5,
      loop: 'ping-pong',
    });
    expect(pongCycle.timeSec).toBe(3.5);
    expect(pongCycle.direction).toBe(-1);
    expect(pongCycle.cycle).toBe(0);
  });

  test('frame times are inclusive and bounded', () => {
    expect(motionFrameTimes(2, 2)).toEqual([0, 0.5, 1, 1.5, 2]);
    expect(motionFrameTimes(0, 24)).toEqual([]);
    expect(motionFrameTimes(2, 0)).toEqual([]);
  });

  test('junk and out-of-limit keyframes refuse by name, never clamp', () => {
    const overLimit = validateMotionStudy(design(), {
      tracks: [{ jointId: 'hinge', keyframes: [{ timeSec: 1, values: [180, 0, 0] }] }],
    });
    expect(overLimit.ok).toBe(false);
    expect(overLimit.refusals[0]).toContain('above its limit 120');
    expect(validateMotionStudy(design(), { tracks: [] }).refusals[0]).toContain(
      'at least one joint track',
    );
    expect(
      validateMotionStudy(design(), {
        tracks: [{ jointId: 'nope', keyframes: [{ timeSec: 1, values: [0, 0, 0] }] }],
      }).refusals[0],
    ).toContain('unknown joint');
    const duplicate = validateMotionStudy(design(), {
      tracks: [
        {
          jointId: 'hinge',
          keyframes: [
            { timeSec: 1, values: [0, 0, 0] },
            { timeSec: 1, values: [10, 0, 0] },
          ],
        },
      ],
    });
    expect(duplicate.refusals[0]).toContain('two keyframes at 1s');
    const short = validateMotionStudy(design(), { ...study, durationSec: 2 });
    expect(short.refusals[0]).toContain('ends before its last keyframe');
    const refused = applyMotionStudy(design(), { tracks: [] }, 0);
    expect(refused.ok).toBe(false);
    expect(refused.document).toBeNull();
    expect(resolveMotionPlayback({ durationSec: 4, elapsedSec: 1, speed: 0 }).ok).toBe(false);
    expect(resolveMotionPlayback({ durationSec: 4, elapsedSec: -1 }).refusals[0]).toContain(
      'elapsed',
    );
  });

  test('rigid, suppressed and unused-channel tracks are named', () => {
    const withRigid = design();
    withRigid.joints = [
      ...(withRigid.joints ?? []),
      {
        id: 'fixed',
        name: 'Fixed',
        type: 'rigid',
        parentInstanceId: 'base',
        childInstanceId: 'arm-2',
        origin: [0, 0, 0],
        axis: [0, 0, 1],
        offset: { translation: [0, 0, 0], rotation: [0, 0, 0] },
        values: [0, 0, 0],
      },
    ];
    const rigid = validateMotionStudy(withRigid, {
      tracks: [{ jointId: 'fixed', keyframes: [{ timeSec: 1, values: [0, 0, 0] }] }],
    });
    expect(rigid.refusals[0]).toContain('rigid');
    const unused = validateMotionStudy(design(), {
      tracks: [
        {
          jointId: 'hinge',
          keyframes: [
            { timeSec: 0, values: [0, 5, 0] },
            { timeSec: 1, values: [10, 5, 0] },
          ],
        },
      ],
    });
    expect(unused.ok).toBe(true);
    expect(unused.warnings[0]).toContain('ignores channel 1');
  });
});
