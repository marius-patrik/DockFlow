import { describe, expect, test } from 'bun:test';
import {
  curveOfPoint,
  curveOfPointFields,
  curveQuadrilateral,
  endpointSelection,
  filletCurve,
  type GridValue,
  gridBoolean,
  gridClip,
  gridMean,
  pointsToCurves,
  reverseCurve,
  type SplineValue,
  setSplineCyclic,
} from '@dockflow/plugin-3d/functions/curve-volume-editing';
<<<<<<< HEAD
import type { Vec3 } from '@dockflow/plugin-3d/functions/scene-types';
=======
import type { Vec3 } from '../../../packages/client/src/lib/cad/surface';
>>>>>>> origin/agent/fix-final-devtools

const spline = (points: Vec3[], cyclic = false): SplineValue => ({
  points,
  radius: points.map((_, i) => 1 + i),
  tilt: points.map((_, i) => i / 10),
  cyclic,
});

const grid = (values: number[], resolution: [number, number, number] = [2, 1, 1]): GridValue => ({
  name: 'density',
  resolution,
  min: [0, 0, 0],
  voxelSize: 0.5,
  background: 0,
  values,
});

describe('reverseCurve / setSplineCyclic', () => {
  test('reverse flips points and carries radius/tilt; twice is identity', () => {
    const curve = spline([
      [0, 0, 0],
      [1, 0, 0],
      [1, 1, 0],
    ]);
    const reversed = reverseCurve(curve);
    expect(reversed.ok).toBe(true);
    if (!reversed.ok) return;
    expect(reversed.value.points).toEqual([
      [1, 1, 0],
      [1, 0, 0],
      [0, 0, 0],
    ]);
    expect(reversed.value.radius).toEqual([3, 2, 1]);
    const twice = reverseCurve(reversed.value);
    expect(twice.ok && twice.value).toEqual(curve);
  });

  test('closing needs three points; opening always works', () => {
    expect(
      setSplineCyclic(
        spline([
          [0, 0, 0],
          [1, 0, 0],
        ]),
        true,
      ).ok,
    ).toBe(false);
    const closed = setSplineCyclic(
      spline([
        [0, 0, 0],
        [1, 0, 0],
        [1, 1, 0],
      ]),
      true,
    );
    expect(closed.ok && closed.value.cyclic).toBe(true);
    expect(closed.ok && closed.value.points.length).toBe(3);
    const opened = setSplineCyclic(
      spline(
        [
          [0, 0, 0],
          [1, 0, 0],
        ],
        true,
      ),
      false,
    );
    expect(opened.ok && opened.value.cyclic).toBe(false);
  });
});

describe('endpointSelection', () => {
  test('selects start/end counts, clamps, cyclic selects nothing', () => {
    const curve = spline([
      [0, 0, 0],
      [1, 0, 0],
      [2, 0, 0],
      [3, 0, 0],
    ]);
    const selection = endpointSelection(curve, 1, 2);
    expect(selection.ok && selection.value).toEqual([true, false, true, true]);
    const clamped = endpointSelection(curve, 99, 0);
    expect(clamped.ok && clamped.value).toEqual([true, true, true, true]);
    const cyclic = endpointSelection({ ...curve, cyclic: true }, 2, 2);
    expect(cyclic.ok && cyclic.value).toEqual([false, false, false, false]);
    expect(endpointSelection(curve, -1, 0).ok).toBe(false);
  });
});

describe('curveOfPoint', () => {
  test('fields map concatenated points to curve and local index', () => {
    const curves = [
      spline([
        [0, 0, 0],
        [1, 0, 0],
      ]),
      spline([
        [2, 0, 0],
        [3, 0, 0],
        [4, 0, 0],
      ]),
    ];
    const fields = curveOfPointFields(curves);
    expect(fields.ok && fields.value.curveIndex).toEqual([0, 0, 1, 1, 1]);
    expect(fields.ok && fields.value.indexInCurve).toEqual([0, 1, 0, 1, 2]);
    const lookup = curveOfPoint(curves, 3);
    expect(lookup.ok && lookup.value).toEqual({ curveIndex: 1, indexInCurve: 1 });
    expect(curveOfPoint(curves, 5).ok).toBe(false);
  });
});

describe('pointsToCurves', () => {
  test('groups by id in first-appearance order, sorts by weight', () => {
    const result = pointsToCurves(
      [
        { position: [0, 0, 0] },
        { position: [10, 0, 0] },
        { position: [2, 0, 0], radius: 0.5 },
        { position: [1, 0, 0] },
      ],
      [7, 3, 7, 7],
      [0, 0, 2, 1],
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.length).toBe(2);
    expect(result.value[0]?.points).toEqual([
      [0, 0, 0],
      [1, 0, 0],
      [2, 0, 0],
    ]);
    expect(result.value[0]?.radius).toEqual([1, 1, 0.5]);
    expect(result.value[1]?.points).toEqual([[10, 0, 0]]);
  });

  test('no group ids makes one spline; bad shapes refused by name', () => {
    const single = pointsToCurves([{ position: [0, 0, 0] }, { position: [1, 0, 0] }]);
    expect(single.ok && single.value.length).toBe(1);
    expect(pointsToCurves([]).ok).toBe(false);
    expect(pointsToCurves([{ position: [0, 0, 0] }], [1, 2]).ok).toBe(false);
    expect(pointsToCurves([{ position: [Number.NaN, 0, 0] }]).ok).toBe(false);
  });
});

describe('curveQuadrilateral', () => {
  test('cyclic quad, resolution subdivides each edge once per corner', () => {
    const quad = curveQuadrilateral(
      [
        [0, 0, 0],
        [2, 0, 0],
        [2, 2, 0],
        [0, 2, 0],
      ],
      2,
    );
    expect(quad.ok).toBe(true);
    if (!quad.ok) return;
    expect(quad.value.cyclic).toBe(true);
    expect(quad.value.points).toEqual([
      [0, 0, 0],
      [1, 0, 0],
      [2, 0, 0],
      [2, 1, 0],
      [2, 2, 0],
      [1, 2, 0],
      [0, 2, 0],
      [0, 1, 0],
    ]);
    expect(
      curveQuadrilateral(
        [
          [0, 0, 0],
          [1, 0, 0],
          [1, 1, 0],
          [0, 1, 0],
        ],
        0,
      ).ok,
    ).toBe(false);
  });
});

describe('filletCurve', () => {
  test('right-angle corner becomes a tangent arc, endpoints kept', () => {
    const curve = spline([
      [0, 0, 0],
      [2, 0, 0],
      [2, 2, 0],
    ]);
    const filleted = filletCurve(curve, { radius: 1, count: 2 });
    expect(filleted.ok).toBe(true);
    if (!filleted.ok) return;
    // endpoint + 3 arc points + endpoint
    expect(filleted.value.points.length).toBe(5);
    expect(filleted.value.points[0]).toEqual([0, 0, 0]);
    expect(filleted.value.points[1]).toEqual([1, 0, 0]);
    expect(filleted.value.points[3]).toEqual([2, 1, 0]);
    expect(filleted.value.points[4]).toEqual([2, 2, 0]);
    const mid = filleted.value.points[2] as Vec3;
    expect(mid[0]).toBeCloseTo(1.75);
    expect(mid[1]).toBeCloseTo(0.25);
  });

  test('limit radius clamps trim to half the shorter segment', () => {
    const curve = spline([
      [0, 0, 0],
      [2, 0, 0],
      [2, 0.4, 0],
    ]);
    const filleted = filletCurve(curve, { radius: 10, count: 1 });
    expect(filleted.ok).toBe(true);
    if (!filleted.ok) return;
    // trim clamped to 0.2: arc starts at x = 1.8 on the long edge
    expect((filleted.value.points[1] as Vec3)[0]).toBeCloseTo(1.8);
  });

  test('zero radius and collinear corners pass through; bad params refused', () => {
    const curve = spline([
      [0, 0, 0],
      [1, 0, 0],
      [2, 0, 0],
    ]);
    const zero = filletCurve(curve, { radius: 0 });
    expect(zero.ok && zero.value.points).toEqual(curve.points);
    const straight = filletCurve(curve, { radius: 0.5, count: 4 });
    expect(straight.ok && straight.value.points).toEqual(curve.points);
    expect(filletCurve(curve, { radius: -1 }).ok).toBe(false);
    expect(filletCurve(curve, { radius: 1, count: 0 }).ok).toBe(false);
  });

  test('cyclic spline fillets every corner and stays cyclic', () => {
    const quad = curveQuadrilateral([
      [0, 0, 0],
      [2, 0, 0],
      [2, 2, 0],
      [0, 2, 0],
    ]);
    expect(quad.ok).toBe(true);
    if (!quad.ok) return;
    const filleted = filletCurve(quad.value, { radius: 0.5, count: 1 });
    expect(filleted.ok && filleted.value.cyclic).toBe(true);
    expect(filleted.ok && filleted.value.points.length).toBe(8);
  });
});

describe('grid operations', () => {
  test('SDF boolean identities: union min, intersection max, difference max(a,-b)', () => {
    const a = grid([-1, 2]);
    const b = grid([0.5, -3]);
    const union = gridBoolean(a, b, 'union');
    expect(union.ok && union.value.values).toEqual([-1, -3]);
    const intersection = gridBoolean(a, b, 'intersection');
    expect(intersection.ok && intersection.value.values).toEqual([0.5, 2]);
    const difference = gridBoolean(a, b, 'difference');
    expect(difference.ok && difference.value.values).toEqual([-0.5, 3]);
  });

  test('mismatched grid shapes refused, not resampled', () => {
    const a = grid([1, 2]);
    const b = { ...grid([1, 2]), voxelSize: 1 };
    const result = gridBoolean(a, b, 'union');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues[0]?.code).toBe('grid-shape-mismatch');
  });

  test('clip clamps values and background; inverted bounds refused', () => {
    const clipped = gridClip({ ...grid([-5, 5]), background: 9 }, -1, 1);
    expect(clipped.ok && clipped.value.values).toEqual([-1, 1]);
    expect(clipped.ok && clipped.value.background).toBe(1);
    expect(gridClip(grid([0, 0]), 2, 1).ok).toBe(false);
  });

  test('mean blur spreads a spike over the 3x3x3 neighbourhood, conserving with background', () => {
    const spike = grid([27], [1, 1, 1]);
    const blurred = gridMean(spike, 1);
    // only the centre cell exists; 26 of 27 neighbours read background 0
    expect(blurred.ok && blurred.value.values).toEqual([1]);
    const identity = gridMean(grid([3, 4]), 0);
    expect(identity.ok && identity.value.values).toEqual([3, 4]);
    expect(gridMean(grid([3, 4]), -1).ok).toBe(false);
  });

  test('invalid grids refused by name', () => {
    expect(gridClip(grid([1], [2, 1, 1]), 0, 1).ok).toBe(false);
    expect(gridMean(grid([Number.POSITIVE_INFINITY, 0])).ok).toBe(false);
  });
});
