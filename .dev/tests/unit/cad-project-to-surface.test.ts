import { describe, expect, test } from 'bun:test';
import {
  projectToSurface,
  projectToSurfaceCatalogue,
} from '../../../packages/client/src/lib/cad/project-to-surface';

const closeVec = (actual: readonly number[] | null, expected: readonly number[]) => {
  expect(actual).not.toBeNull();
  expected.forEach((value, i) => {
    expect(actual?.[i]).toBeCloseTo(value, 9);
  });
};

describe('cad project to surface (row 39)', () => {
  test('catalogue names faces, modes and unsupported remainder', () => {
    const catalogue = projectToSurfaceCatalogue();
    expect(catalogue.faces).toEqual(['plane', 'cylinder', 'sphere']);
    expect(catalogue.modes).toEqual(['closest', 'along-vector']);
    expect(catalogue.unsupported).toContain('torus face');
  });

  test('closest onto a tilted plane lands on the plane with its normal', () => {
    const result = projectToSurface({
      points: [
        [0, 0, 10],
        [10, 0, 10],
      ],
      face: { kind: 'plane', point: [0, 0, 0], normal: [0, 0, 2] },
    });
    expect(result.ok).toBe(true);
    closeVec(result.points[0]?.projected ?? null, [0, 0, 0]);
    closeVec(result.points[0]?.normal ?? null, [0, 0, 1]);
    expect(result.points[0]?.distanceMm).toBeCloseTo(10, 9);
    expect(result.projectedLengthMm).toBeCloseTo(10, 9);
    expect(result.maxDistanceMm).toBeCloseTo(10, 9);
  });

  test('closest onto cylinder and sphere keeps axial/radial geometry', () => {
    const cylinder = projectToSurface({
      points: [[30, 40, 7]],
      face: {
        kind: 'cylinder',
        axisPoint: [0, 0, 0],
        axisDirection: [0, 0, 1],
        radiusMm: 10,
      },
    });
    expect(cylinder.ok).toBe(true);
    closeVec(cylinder.points[0]?.projected ?? null, [6, 8, 7]);
    closeVec(cylinder.points[0]?.normal ?? null, [0.6, 0.8, 0]);
    expect(cylinder.points[0]?.distanceMm).toBeCloseTo(40, 9);

    const sphere = projectToSurface({
      points: [[0, 0, 20]],
      face: { kind: 'sphere', center: [0, 0, 0], radiusMm: 5 },
    });
    closeVec(sphere.points[0]?.projected ?? null, [0, 0, 5]);
    expect(sphere.points[0]?.distanceMm).toBeCloseTo(15, 9);
  });

  test('along-vector picks nearest or farthest piercing hit', () => {
    const face = {
      kind: 'sphere' as const,
      center: [0, 0, 0] as [number, number, number],
      radiusMm: 5,
    };
    const mode = {
      kind: 'along-vector' as const,
      direction: [0, 0, -1] as [number, number, number],
    };
    const nearest = projectToSurface({ points: [[0, 0, 20]], face, mode });
    closeVec(nearest.points[0]?.projected ?? null, [0, 0, 5]);
    const farthest = projectToSurface({
      points: [[0, 0, 20]],
      face,
      mode: { ...mode, hit: 'farthest' },
    });
    closeVec(farthest.points[0]?.projected ?? null, [0, 0, -5]);
    closeVec(farthest.points[0]?.normal ?? null, [0, 0, -1]);

    const cylinder = projectToSurface({
      points: [[20, 0, 3]],
      face: {
        kind: 'cylinder',
        axisPoint: [0, 0, 0],
        axisDirection: [0, 0, 1],
        radiusMm: 10,
      },
      mode: { kind: 'along-vector', direction: [-1, 0, 0] },
    });
    closeVec(cylinder.points[0]?.projected ?? null, [10, 0, 3]);
  });

  test('along-vector onto a plane, and closed-loop length', () => {
    const result = projectToSurface({
      points: [
        [0, 0, 10],
        [10, 0, 10],
        [10, 10, 10],
        [0, 10, 10],
      ],
      face: { kind: 'plane', point: [0, 0, 0], normal: [0, 0, 1] },
      mode: { kind: 'along-vector', direction: [0, 0, -1] },
      closed: true,
    });
    expect(result.ok).toBe(true);
    expect(result.projectedLengthMm).toBeCloseTo(40, 9);
  });

  test('named refusals are per-point and fail closed', () => {
    const axis = projectToSurface({
      points: [
        [0, 0, 5],
        [20, 0, 5],
      ],
      face: {
        kind: 'cylinder',
        axisPoint: [0, 0, 0],
        axisDirection: [0, 0, 1],
        radiusMm: 10,
      },
    });
    expect(axis.ok).toBe(false);
    expect(axis.points[0]?.projected).toBeNull();
    expect(axis.refusals[0]?.code).toBe('point-on-cylinder-axis');
    closeVec(axis.points[1]?.projected ?? null, [10, 0, 5]);

    const centre = projectToSurface({
      points: [[1, 1, 1]],
      face: { kind: 'sphere', center: [1, 1, 1], radiusMm: 5 },
    });
    expect(centre.refusals[0]?.code).toBe('point-at-sphere-centre');

    const miss = projectToSurface({
      points: [[20, 0, 20]],
      face: { kind: 'sphere', center: [0, 0, 0], radiusMm: 5 },
      mode: { kind: 'along-vector', direction: [0, 0, -1] },
    });
    expect(miss.refusals[0]?.code).toBe('ray-misses-face');

    const behind = projectToSurface({
      points: [[0, 0, 10]],
      face: { kind: 'plane', point: [0, 0, 0], normal: [0, 0, 1] },
      mode: { kind: 'along-vector', direction: [0, 0, 1] },
    });
    expect(behind.refusals[0]?.code).toBe('intersection-behind-curve');

    const parallel = projectToSurface({
      points: [[0, 0, 10]],
      face: { kind: 'plane', point: [0, 0, 0], normal: [0, 0, 1] },
      mode: { kind: 'along-vector', direction: [1, 0, 0] },
    });
    expect(parallel.refusals[0]?.code).toBe('ray-parallel-to-plane');
  });

  test('degenerate inputs and max-distance refuse by name', () => {
    expect(
      projectToSurface({
        points: [],
        face: { kind: 'plane', point: [0, 0, 0], normal: [0, 0, 1] },
      }).refusals[0]?.code,
    ).toBe('empty-curve');
    expect(
      projectToSurface({
        points: [[Number.NaN, 0, 0]],
        face: { kind: 'plane', point: [0, 0, 0], normal: [0, 0, 1] },
      }).refusals[0]?.code,
    ).toBe('non-finite-point');
    expect(
      projectToSurface({
        points: [[0, 0, 10]],
        face: { kind: 'sphere', center: [0, 0, 0], radiusMm: 0 },
      }).refusals[0]?.code,
    ).toBe('degenerate-face');
    expect(
      projectToSurface({
        points: [[0, 0, 10]],
        face: { kind: 'plane', point: [0, 0, 0], normal: [0, 0, 1] },
        mode: { kind: 'along-vector', direction: [0, 0, 0] },
      }).refusals[0]?.code,
    ).toBe('degenerate-direction');
    const capped = projectToSurface({
      points: [[0, 0, 10]],
      face: { kind: 'plane', point: [0, 0, 0], normal: [0, 0, 1] },
      maxDistanceMm: 5,
    });
    expect(capped.ok).toBe(false);
    expect(capped.refusals[0]?.code).toBe('beyond-max-distance');
    expect(capped.projectedPoints).toEqual([]);
  });

  test('property: closest projections lie on the sphere at radius', () => {
    for (const point of [
      [3, 4, 12],
      [-8, 2, 1],
      [0.5, -0.5, 0.25],
    ] as const) {
      const result = projectToSurface({
        points: [[...point]],
        face: { kind: 'sphere', center: [1, -1, 2], radiusMm: 7 },
      });
      const projected = result.points[0]?.projected;
      expect(projected).not.toBeNull();
      const radius = Math.hypot(
        (projected?.[0] ?? 0) - 1,
        (projected?.[1] ?? 0) + 1,
        (projected?.[2] ?? 0) - 2,
      );
      expect(radius).toBeCloseTo(7, 9);
    }
  });
});
