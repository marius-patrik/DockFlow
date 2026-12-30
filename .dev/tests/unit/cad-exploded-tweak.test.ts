import { describe, expect, test } from 'bun:test';
import {
  constrainExplodedDelta,
  explodedTweakCatalogue,
  resolveExplodedTweaks,
} from '../../../packages/client/src/lib/cad/exploded-tweak';

const components = [
  { id: 'base', centre: [0, 0, 0] as [number, number, number], grounded: true },
  { id: 'lid', centre: [0, 0, 10] as [number, number, number] },
  { id: 'bolt', centre: [20, 0, 10] as [number, number, number] },
];

describe('cad exploded tweak', () => {
  test('catalogue names modes, trails and axes', () => {
    expect(explodedTweakCatalogue()).toEqual({
      modes: ['axis', 'plane', 'free'],
      trailStyles: ['straight', 'axis', 'none'],
      axes: ['x', 'y', 'z'],
    });
  });

  test('axis tweak projects the drag and snaps along the axis', () => {
    const result = resolveExplodedTweaks(components, [
      { componentId: 'lid', delta: [7, -3, 12.4], mode: 'axis', axis: 'z', snapMm: 5 },
    ]);
    expect(result.ok).toBe(true);
    expect(result.offsets.lid).toEqual([0, 0, 10]);
    expect(result.centres.lid).toEqual([0, 0, 20]);
    expect(result.applied[0]).toMatchObject({ snapped: true, clamped: false, distanceMm: 10 });
    expect(result.trails).toEqual([
      {
        componentId: 'lid',
        points: [
          [0, 0, 10],
          [0, 0, 20],
        ],
        lengthMm: 10,
      },
    ]);
  });

  test('plane tweak removes the normal component; custom axis is normalised', () => {
    expect(constrainExplodedDelta([3, 4, 9], 'plane', [0, 0, 1])).toEqual({
      delta: [3, 4, 0],
      snapped: false,
    });
    const result = resolveExplodedTweaks(components, [
      { componentId: 'bolt', delta: [10, 10, 0], mode: 'axis', axis: [2, 2, 0] },
    ]);
    // Projection onto unit (1,1,0)/√2 of (10,10,0) is (10,10,0) itself.
    expect(result.offsets.bolt).toEqual([10, 10, 0]);
  });

  test('composes on auto-explode and manual offsets, clamps max travel', () => {
    const result = resolveExplodedTweaks(
      components,
      [{ componentId: 'bolt', delta: [30, 40, 0], mode: 'free', maxDistanceMm: 25 }],
      { factor: 1, manual: { lid: [0, 0, 30] } },
    );
    expect(result.ok).toBe(true);
    // Manual replaces auto for lid; bolt auto offset is centre−centroid.
    expect(result.offsets.lid).toEqual([0, 0, 30]);
    const bolt = result.applied.find((entry) => entry.componentId === 'bolt');
    expect(bolt?.clamped).toBe(true);
    expect(bolt?.distanceMm).toBeCloseTo(25, 5);
  });

  test('axis trail elbows x then y then z and drops zero legs', () => {
    const result = resolveExplodedTweaks(
      components,
      [{ componentId: 'lid', delta: [5, 0, 8], mode: 'free' }],
      { trailStyle: 'axis' },
    );
    expect(result.trails).toEqual([
      {
        componentId: 'lid',
        points: [
          [0, 0, 10],
          [5, 0, 10],
          [5, 0, 18],
        ],
        lengthMm: 13,
      },
    ]);
    const none = resolveExplodedTweaks(
      components,
      [{ componentId: 'lid', delta: [5, 0, 8], mode: 'free' }],
      { trailStyle: 'none' },
    );
    expect(none.trails).toEqual([]);
    expect(none.offsets.lid).toEqual([5, 0, 8]);
  });

  test('refuses by name and applies nothing on any invalid tweak', () => {
    const result = resolveExplodedTweaks(components, [
      { componentId: 'lid', delta: [0, 0, 5] },
      { componentId: 'base', delta: [0, 0, 5] },
      { componentId: 'ghost', delta: [0, 0, 5] },
      { componentId: 'lid', delta: [0, 0, 1] },
      { componentId: 'bolt', delta: [0, 0, 5], axis: [0, 0, 0], snapMm: 0, maxDistanceMm: -1 },
    ]);
    expect(result.ok).toBe(false);
    expect(result.offsets).toEqual({});
    expect(result.trails).toEqual([]);
    expect(result.errors.map((error) => error.code)).toEqual([
      'grounded-component',
      'unknown-component',
      'duplicate-tweak',
      'invalid-snap',
      'invalid-max-distance',
      'zero-axis',
    ]);
  });

  test('non-finite and duplicate components refuse; inputs are not mutated', () => {
    const frozen = JSON.parse(JSON.stringify(components)) as typeof components;
    const bad = resolveExplodedTweaks(
      [...components, { id: 'lid', centre: [Number.NaN, 0, 0] }],
      [{ componentId: 'lid', delta: [Number.POSITIVE_INFINITY, 0, 0] }],
      { factor: Number.NaN, manual: { ghost: [0, 0, 1] } },
    );
    expect(bad.ok).toBe(false);
    expect(bad.errors.map((error) => error.code)).toContain('duplicate-component');
    expect(bad.errors.map((error) => error.code)).toContain('invalid-factor');
    expect(components).toEqual(frozen);
  });

  test('snap in free mode rounds per component and reports snapped', () => {
    const result = resolveExplodedTweaks(components, [
      { componentId: 'lid', delta: [2.6, -2.4, 0.1], mode: 'free', snapMm: 1 },
    ]);
    expect(result.offsets.lid).toEqual([3, -2, 0]);
    expect(result.applied[0]?.snapped).toBe(true);
  });
});
