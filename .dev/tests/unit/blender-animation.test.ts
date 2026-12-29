import { describe, expect, test } from 'bun:test';
import {
  applyAnimationOperator,
  easeValue,
  evaluateAnimation,
  evaluateCurve,
  evaluateExpression,
  normalizeAnimation,
} from '../../../packages/client/src/lib/blender/animation';
import type { BlenderFCurve } from '../../../packages/client/src/lib/blender/scene-types';
import { defaultSceneDocument } from '../../../packages/client/src/lib/blender/scene-types';

function curve(partial: Partial<BlenderFCurve> = {}): BlenderFCurve {
  return {
    id: 'c1',
    dataPath: 'objects.cube.transform.position',
    arrayIndex: 1,
    group: '',
    mute: false,
    extrapolation: 'constant',
    modifiers: [],
    keyframes: [
      {
        frame: 1,
        value: 0,
        type: 'keyframe',
        interpolation: 'linear',
        easing: 'auto',
        easingMode: 'inOut',
        handleLeft: [0, 0],
        handleRight: [2, 0],
        handleType: 'auto',
      },
      {
        frame: 11,
        value: 10,
        type: 'keyframe',
        interpolation: 'linear',
        easing: 'auto',
        easingMode: 'inOut',
        handleLeft: [10, 10],
        handleRight: [12, 10],
        handleType: 'auto',
      },
    ],
    ...partial,
  };
}

describe('blender animation', () => {
  test('normalize repairs junk and defaults', () => {
    const document = defaultSceneDocument();
    document.animation = { frameEnd: -5, actions: [{ id: 'a', curves: [curve()] }] } as never;
    const data = normalizeAnimation(document);
    expect(data.fps).toBe(24);
    expect(data.frameEnd).toBeGreaterThanOrEqual(data.frameStart);
    expect(data.activeActionId).toBe('a');
  });

  test('linear, constant, bezier and easing evaluation', () => {
    expect(evaluateCurve(curve(), 6)).toBeCloseTo(5);
    const constant = curve();
    (constant.keyframes[0] as never as { interpolation: string }).interpolation = 'constant';
    expect(evaluateCurve(constant, 6)).toBe(0);
    expect(easeValue('quad', 'in', 0.5)).toBeCloseTo(0.25);
    expect(easeValue('bounce', 'out', 1)).toBeCloseTo(1);
    expect(easeValue('elastic', 'in', 0)).toBe(0);
    const bezier = curve();
    for (const key of bezier.keyframes) key.interpolation = 'bezier';
    expect(evaluateCurve(bezier, 6)).toBeGreaterThan(0);
    expect(evaluateCurve(bezier, 6)).toBeLessThan(10);
  });

  test('extrapolation and modifiers', () => {
    const linear = curve({ extrapolation: 'linear' });
    expect(evaluateCurve(linear, 21)).toBeCloseTo(20);
    const limited = curve({
      modifiers: [{ id: 'm', type: 'limits', mute: false, params: [0, 0, 0, 3], mode: '' }],
    });
    expect(evaluateCurve(limited, 11)).toBe(3);
    const stepped = curve({
      modifiers: [{ id: 'm', type: 'stepped', mute: false, params: [5, 1], mode: '' }],
    });
    expect(evaluateCurve(stepped, 9)).toBeCloseTo(evaluateCurve(curve(), 6));
    const noise = curve({
      modifiers: [{ id: 'm', type: 'noise', mute: false, params: [0.1, 0.5, 0, 1], mode: '' }],
    });
    expect(evaluateCurve(noise, 6)).toBe(evaluateCurve(noise, 6));
    const generator = curve({
      modifiers: [{ id: 'm', type: 'generator', mute: false, params: [1, 2], mode: '' }],
    });
    expect(evaluateCurve(generator, 3)).toBe(7);
  });

  test('insert keyframe from keying set, move/delete keys', () => {
    const document = defaultSceneDocument();
    const object = document.objects[0] as never as {
      id: string;
      transform: { position: number[] };
    };
    object.transform.position = [1, 2, 3];
    applyAnimationOperator(document, 'insertKeyframe', {
      objectId: object.id,
      frame: 1,
      keyingSetId: 'location',
    });
    const data = normalizeAnimation(document);
    expect(data.actions[0]?.curves.length).toBe(3);
    expect(
      evaluateAnimation(document, 1).values[`objects.${object.id}.transform.position[1]`],
    ).toBe(2);
    applyAnimationOperator(document, 'moveKeys', { amount: 10 });
    expect(evaluateAnimation(document, 11).previousKeyframe).toBeNull();
    applyAnimationOperator(document, 'deleteKeys', { frame: 11 });
    expect(normalizeAnimation(document).actions[0]?.curves[0]?.keyframes.length).toBe(0);
  });

  test('drivers: scripted expression, averaged, distance, junk refused', () => {
    expect(evaluateExpression('sin(frame / 12) + pi', { frame: 0 })).toBeCloseTo(Math.PI);
    expect(() => evaluateExpression('process.exit()', {})).toThrow();
    const document = defaultSceneDocument();
    applyAnimationOperator(document, 'addDriver', {
      dataPath: 'objects.cube.transform.position',
      arrayIndex: 1,
      driver: { type: 'scripted', expression: 'frame * 2', variables: [] },
    });
    expect(evaluateAnimation(document, 5).values['objects.cube.transform.position[1]']).toBe(10);
  });

  test('NLA push-down blends over base, markers, shape keys, bake', () => {
    const document = defaultSceneDocument();
    const object = document.objects[0] as never as { id: string };
    applyAnimationOperator(document, 'insertKeyframe', {
      objectId: object.id,
      frame: 1,
      keyingSetId: 'location',
    });
    applyAnimationOperator(document, 'pushDownAction', {});
    const data = normalizeAnimation(document);
    expect(data.nlaTracks[0]?.strips.length).toBe(1);
    applyAnimationOperator(document, 'addMarker', { frame: 1, name: 'Start' });
    expect(evaluateAnimation(document, 1).markers).toContain('Start');
    applyAnimationOperator(document, 'addShapeKey', { objectId: object.id });
    applyAnimationOperator(document, 'addShapeKey', { objectId: object.id, name: 'Smile.L' });
    const key = normalizeAnimation(document).shapeKeys[1];
    applyAnimationOperator(document, 'updateShapeKey', {
      shapeKeyId: key?.id,
      shapeKey: { value: 0.5 },
    });
    applyAnimationOperator(document, 'mirrorShapeKey', { shapeKeyId: key?.id });
    expect(normalizeAnimation(document).shapeKeys.some((entry) => entry.name === 'Smile.R')).toBe(
      true,
    );
    applyAnimationOperator(document, 'updateSettings', {
      settings: { frameStart: 1, frameEnd: 5 },
    });
    applyAnimationOperator(document, 'bakeAction', { amount: 1 });
    const baked = normalizeAnimation(document).actions.find(
      (entry) => entry.name === 'BakedAction',
    );
    expect(baked?.curves[0]?.keyframes.length).toBe(5);
  });

  test('time remapping scales evaluation frame', () => {
    const document = defaultSceneDocument();
    applyAnimationOperator(document, 'addCurve', { frame: 1, value: 0 });
    const data = normalizeAnimation(document);
    const actionCurve = data.actions[0]?.curves[0];
    if (actionCurve)
      actionCurve.keyframes.push({
        frame: 11,
        value: 10,
        type: 'keyframe',
        interpolation: 'linear',
        easing: 'auto',
        easingMode: 'inOut',
        handleLeft: [10, 10],
        handleRight: [12, 10],
        handleType: 'auto',
      });
    applyAnimationOperator(document, 'updateSettings', {
      settings: { timeRemapOld: 100, timeRemapNew: 200 },
    });
    expect(evaluateAnimation(document, 3).remappedFrame).toBe(6);
  });
});
