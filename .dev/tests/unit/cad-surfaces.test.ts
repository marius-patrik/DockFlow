import { describe, expect, test } from 'bun:test';
import { patchRingBlend } from '../../../packages/client/src/lib/cad/patch-ring-blend';
import { resamplePolyline } from '../../../packages/client/src/lib/cad/resample-polyline';
import { resolveExtend } from '../../../packages/client/src/lib/cad/resolve-extend';
import { resolvePatch } from '../../../packages/client/src/lib/cad/resolve-patch';
import { resolveRuled } from '../../../packages/client/src/lib/cad/resolve-ruled';
import { resolveSweepSurface } from '../../../packages/client/src/lib/cad/resolve-sweep-surface';
import { resolveTrim } from '../../../packages/client/src/lib/cad/resolve-trim';
import { samplePolyline } from '../../../packages/client/src/lib/cad/sample-polyline';
import { surfaceCatalogue } from '../../../packages/client/src/lib/cad/surfaces-surface-catalogue';
import { sweepSections } from '../../../packages/client/src/lib/cad/sweep-sections';

describe('cad surfaces (slice 32)', () => {
  test('catalogue lists every kind and option set', () => {
    const catalogue = surfaceCatalogue();
    expect(catalogue.kinds).toContain('sweepSurface');
    expect(catalogue.kinds).toContain('untrimSurface');
    expect(catalogue.edgeConditions).toEqual(['g0', 'g1', 'g2']);
    expect(catalogue.ruledDirectionTypes).toEqual(['normal', 'tangent', 'sweep']);
    expect(catalogue.trimKeepSides).toEqual(['inside', 'outside', 'both']);
    expect(catalogue.extendTypes).toEqual(['natural', 'linear']);
  });

  test('polyline sampling is arc-length even and clamped', () => {
    const path: Array<[number, number, number]> = [
      [0, 0, 0],
      [30, 0, 0],
      [30, 10, 0],
    ];
    expect(samplePolyline(path, 0)).toEqual([0, 0, 0]);
    expect(samplePolyline(path, 1)).toEqual([30, 10, 0]);
    expect(samplePolyline(path, 0.75)).toEqual([30, 0, 0]);
    expect(samplePolyline(path, 5)).toEqual([30, 10, 0]);
    expect(resamplePolyline(path, 5)).toHaveLength(5);
    expect(samplePolyline([], 0.5)).toEqual([0, 0, 0]);
  });

  test('sweep sections pin profile end/start to rails exactly', () => {
    const profile: Array<[number, number, number]> = [
      [0, 0, 0],
      [10, 0, 0],
      [20, 0, 0],
    ];
    const path: Array<[number, number, number]> = [
      [0, 0, 0],
      [0, 40, 0],
    ];
    const rail: Array<[number, number, number]> = [
      [30, 0, 0],
      [10, 40, 5],
    ];
    const sections = sweepSections(profile, path, [rail]);
    expect(sections[0]?.[0]).toEqual([0, 0, 0]);
    expect(sections[0]?.[2]).toEqual([30, 0, 0]);
    expect(sections[1]?.[2]).toEqual([10, 40, 5]);
    // Midpoint of the profile blends halfway to the rail.
    expect(sections[0]?.[1]).toEqual([15, 0, 0]);
    const resolved = resolveSweepSurface({ profile, path, rails: [rail, [[0, 0, 0]]] });
    expect(resolved.rails).toHaveLength(1);
    expect(resolved.warnings.join(' ')).toContain('fewer than two points');
    expect(resolveSweepSurface({}).warnings.length).toBeGreaterThan(0);
  });

  test('patch resolves conditions, guides, loop area; junk tolerated', () => {
    const boundary: Array<[number, number, number]> = [
      [0, 0, 0],
      [40, 0, 0],
      [40, 30, 0],
      [0, 30, 0],
      [0, 0, 0],
    ];
    const patch = resolvePatch({
      boundary,
      edgeConditions: ['g1', 'g2'],
      guides: [
        [
          [0, 15, 0],
          [20, 15, 6],
          [40, 15, 0],
        ],
        [[1, 1, 1]],
      ],
      guidePoints: [[20, 15, 6]],
    });
    expect(patch.boundary).toHaveLength(4);
    expect(patch.edgeConditions).toEqual(['g1', 'g2', 'g0', 'g0']);
    expect(patch.loopArea).toBeCloseTo(1200, 9);
    expect(patch.centre).toEqual([20, 15, 0]);
    expect(patch.guides).toHaveLength(1);
    expect(patch.warnings.join(' ')).toContain('edge conditions 2 for 4');
    expect(patchRingBlend('g0')).toBeGreaterThan(patchRingBlend('g1'));
    expect(patchRingBlend('g1')).toBeGreaterThan(patchRingBlend('g2'));
    const outside = resolvePatch({ boundary, guidePoints: [[100, 15, 0]] });
    expect(outside.warnings.join(' ')).toContain('outside');
    expect(resolvePatch({}).boundary).toEqual([]);
  });

  test('ruled direction types change correspondence as documented', () => {
    const edgeA: Array<[number, number, number]> = [
      [0, 0, 0],
      [40, 0, 0],
    ];
    const edgeB: Array<[number, number, number]> = [
      [0, 30, 0],
      [40, 30, 0],
    ];
    const normal = resolveRuled({ edgeA, edgeB, directionType: 'normal' });
    expect(normal.rulings).toEqual([
      [
        [0, 0, 0],
        [0, 30, 0],
      ],
      [
        [40, 0, 0],
        [40, 30, 0],
      ],
    ]);
    const tangent = resolveRuled({ edgeA, edgeB, directionType: 'tangent', tangentShift: 0.5 });
    expect(tangent.rulings[0]?.[1]).toEqual([20, 30, 0]);
    const sweep = resolveRuled({
      edgeA,
      edgeB,
      directionType: 'sweep',
      direction: [0, 0, 2],
      distance: 5,
    });
    expect(sweep.edgeB[0]).toEqual([0, 30, 5]);
    expect(resolveRuled({}).warnings.length).toBe(2);
  });

  test('trim and extend resolution with warnings', () => {
    const trim = resolveTrim({ tool: 'plane', keepSide: 'both', planeNormal: [2, 0, 0] });
    expect(trim.keepSide).toBe('both');
    expect(trim.planeNormal).toEqual([1, 0, 0]);
    expect(resolveTrim({ tool: 'curve' }).warnings.join(' ')).toContain('closed loop');
    expect(resolveTrim({ tool: 'face' }).face).toBe('right');

    const extend = resolveExtend({ edge: 'east', distance: 10 });
    expect(extend.direction).toEqual([1, 0, 0]);
    expect(extend.distance).toBe(10);
    const toObject = resolveExtend({
      edge: 'east',
      edgePoints: [
        [40, 0, 0],
        [40, 30, 0],
      ],
      toPoint: [60, 15, 0],
    });
    expect(toObject.distance).toBe(20);
    const junk = resolveExtend({ distance: 0 });
    expect(junk.distance).toBe(10);
    expect(junk.warnings.length).toBeGreaterThan(0);
  });
});
