import { describe, expect, test } from 'bun:test';
import { composeInstances } from '../../../packages/client/src/lib/cad/compose-instances';
import { pathStations } from '../../../packages/client/src/lib/cad/path-stations';
import { resolveMirror } from '../../../packages/client/src/lib/cad/resolve-mirror';
import { resolvePattern } from '../../../packages/client/src/lib/cad/resolve-pattern';

describe('cad patterns & mirror (slice 30)', () => {
  test('mirror arbitrary plane normalises, face and origin sources', () => {
    const arbitrary = resolveMirror({ planePoint: [5, 0, 0], planeNormal: [2, 0, 0] });
    expect(arbitrary.source).toBe('arbitrary');
    expect(arbitrary.planeNormal).toEqual([1, 0, 0]);
    expect(arbitrary.planePoint).toEqual([5, 0, 0]);
    const face = resolveMirror({ face: 'top' });
    expect(face.source).toBe('face');
    expect(face.planeNormal).toEqual([0, 0, 1]);
    const origin = resolveMirror({ plane: 'YZ', offset: 3 });
    expect(origin.planePoint).toEqual([3, 0, 0]);
    expect(resolveMirror({ planeNormal: [0, 0, 0] }).warnings.length).toBe(1);
  });

  test('rectangular extent divides span, spacing steps, directions apply', () => {
    const extent = resolvePattern({
      patternType: 'rectangular',
      spacingType: 'extent',
      counts: [3, 2, 1],
      extent: [40, 30, 10],
    });
    expect(extent.placedCount).toBe(6);
    expect(extent.instances[1]?.translation).toEqual([20, 0, 0]);
    expect(extent.instances[5]?.translation).toEqual([40, 30, 0]);
    const spacing = resolvePattern({
      patternType: 'rectangular',
      counts: [2, 2, 1],
      spacing: [10, 5, 10],
      directions: [
        [0, 1, 0],
        [1, 0, 0],
      ],
      suppressedInstances: [3],
    });
    expect(spacing.instances[1]?.translation).toEqual([0, 10, 0]);
    expect(spacing.instances[2]?.translation).toEqual([5, 0, 0]);
    expect(spacing.placedCount).toBe(3);
  });

  test('circular step rules match kernel', () => {
    const full = resolvePattern({ patternType: 'circular', count: 4, totalAngle: 360 });
    expect(full.instances.map((i) => i.rotationAngleDeg)).toEqual([0, 90, 180, 270]);
    const partial = resolvePattern({ patternType: 'circular', count: 3, totalAngle: 90 });
    expect(partial.instances.map((i) => i.rotationAngleDeg)).toEqual([0, 45, 90]);
  });

  test('path stations by arc length, tangent rotation, fixed orientation', () => {
    const stations = pathStations(
      [
        [0, 0, 0],
        [30, 0, 0],
        [30, 40, 0],
      ],
      3,
      'extent',
      10,
      70,
    );
    expect(stations.map((s) => s.distance)).toEqual([0, 35, 70]);
    expect(stations[1]?.point).toEqual([30, 5, 0]);
    expect(stations[1]?.tangent).toEqual([0, 1, 0]);
    const tangent = resolvePattern({
      patternType: 'path',
      count: 3,
      spacingType: 'extent',
      pathExtent: 70,
      path: [
        [0, 0, 0],
        [30, 0, 0],
        [30, 40, 0],
      ],
      orientation: 'tangent',
    });
    expect(tangent.instances[1]?.translation).toEqual([30, 5, 0]);
    expect(tangent.instances[1]?.rotationAngleDeg).toBeCloseTo(90);
    const fixed = resolvePattern({
      patternType: 'path',
      count: 2,
      pathSpacing: 10,
      path: [
        [0, 0, 0],
        [0, 30, 0],
      ],
      orientation: 'fixed',
    });
    expect(fixed.instances[1]?.rotationAngleDeg).toBe(0);
    expect(resolvePattern({ patternType: 'path', path: [[0, 0, 0]] }).warnings.length).toBe(1);
  });

  test('nested compose multiplies instances and suppression', () => {
    const outer = resolvePattern({
      patternType: 'rectangular',
      counts: [2, 1, 1],
      spacing: [50, 10, 10],
    }).instances;
    const inner = resolvePattern({
      patternType: 'rectangular',
      counts: [3, 1, 1],
      spacing: [10, 10, 10],
      suppressedInstances: [1],
    }).instances;
    const composed = composeInstances(outer, inner);
    expect(composed.length).toBe(6);
    expect(composed.filter((i) => !i.suppressed).length).toBe(4);
    expect(composed[5]?.translation).toEqual([70, 0, 0]);
  });

  test('junk tolerant counts and types', () => {
    const junk = resolvePattern({
      patternType: 'rectangular',
      counts: [0, 500, 1],
      targetType: 'component',
      computeType: 'adjust',
    });
    expect(junk.warnings.length).toBeGreaterThan(0);
    expect(junk.targetType).toBe('component');
    expect(junk.computeType).toBe('adjust');
  });
});
