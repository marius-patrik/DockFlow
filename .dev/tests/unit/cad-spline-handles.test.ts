import { describe, expect, test } from 'bun:test';
<<<<<<< HEAD
import { buildSpline } from '@dockflow/plugin-cad/functions/sketch-geometry';
=======
>>>>>>> origin/agent/fix-final-devtools
import {
  defaultSplineHandles,
  dragSplineHandle,
  type SplineFitPoint,
  type SplineHandleVec2,
  sampleSplineWithHandles,
  setSplineHandleMode,
  splineHandleGeometry,
  splineSpans,
} from '@dockflow/plugin-cad/functions/spline-handles';
<<<<<<< HEAD
=======
import { buildSpline } from '../../../packages/client/src/lib/cad/sketch-geometry';
>>>>>>> origin/agent/fix-final-devtools

const closeVec = (a: SplineHandleVec2, b: SplineHandleVec2, eps = 1e-9) =>
  Math.abs(a[0] - b[0]) < eps && Math.abs(a[1] - b[1]) < eps;

const FIT: SplineHandleVec2[] = [
  [0, 0],
  [10, 8],
  [20, 0],
  [30, -6],
];

describe('cad spline handles', () => {
  test('default handles reproduce the Catmull-Rom fit spline exactly', () => {
    const { points, refused } = defaultSplineHandles(FIT);
    expect(refused).toEqual([]);
    expect(points[0]?.handleIn).toBeNull();
    expect(points[3]?.handleOut).toBeNull();
    // Interior handle is (next - prev) / 6, mirrored on the in side.
    expect(closeVec(points[1]?.handleOut as SplineHandleVec2, [20 / 6, 0])).toBe(true);
    expect(closeVec(points[1]?.handleIn as SplineHandleVec2, [-20 / 6, 0])).toBe(true);

    const { sampled } = sampleSplineWithHandles(points, 8);
    const entities = buildSpline('fit', FIT, 8);
    expect(sampled.length).toBe(entities.length + 1);
    entities.forEach((entity, i) => {
      if (entity.type !== 'line') throw new Error('expected sampled line segments');
      expect(closeVec(sampled[i] as SplineHandleVec2, [entity.x1, entity.y1], 1e-9)).toBe(true);
    });
    expect(closeVec(sampled[sampled.length - 1] as SplineHandleVec2, [30, -6])).toBe(true);
  });

  test('symmetric drag mirrors magnitude and direction onto the other side', () => {
    const { points } = defaultSplineHandles(FIT);
    const result = dragSplineHandle(points, 1, 'out', [16, 14]);
    expect(result.refused).toEqual([]);
    expect(closeVec(result.points[1]?.handleOut as SplineHandleVec2, [6, 6])).toBe(true);
    expect(closeVec(result.points[1]?.handleIn as SplineHandleVec2, [-6, -6])).toBe(true);
    // Input untouched.
    expect(closeVec(points[1]?.handleOut as SplineHandleVec2, [20 / 6, 0])).toBe(true);
  });

  test('smooth drag aligns direction but keeps the other magnitude', () => {
    const { points } = defaultSplineHandles(FIT);
    const smooth = setSplineHandleMode(points, 1, 'smooth').points;
    const inVec = smooth[1]?.handleIn as SplineHandleVec2;
    const before = Math.hypot(inVec[0], inVec[1]);
    const result = dragSplineHandle(smooth, 1, 'out', [10, 20]);
    const handleIn = result.points[1]?.handleIn as SplineHandleVec2;
    expect(closeVec(result.points[1]?.handleOut as SplineHandleVec2, [0, 12])).toBe(true);
    expect(Math.abs(Math.hypot(...handleIn) - before)).toBeLessThan(1e-9);
    expect(closeVec(handleIn, [0, -before])).toBe(true);
  });

  test('broken drag leaves the other side untouched (corner)', () => {
    const { points } = defaultSplineHandles(FIT);
    const broken = setSplineHandleMode(points, 2, 'broken').points;
    const inBefore = broken[2]?.handleIn as SplineHandleVec2;
    const result = dragSplineHandle(broken, 2, 'out', [26, 6]);
    expect(closeVec(result.points[2]?.handleOut as SplineHandleVec2, [6, 6])).toBe(true);
    expect(closeVec(result.points[2]?.handleIn as SplineHandleVec2, inBefore)).toBe(true);
  });

  test('endpoint drag has no coupling; missing endpoint handle refused', () => {
    const { points } = defaultSplineHandles(FIT);
    const result = dragSplineHandle(points, 0, 'out', [4, -3]);
    expect(result.refused).toEqual([]);
    expect(closeVec(result.points[0]?.handleOut as SplineHandleVec2, [4, -3])).toBe(true);
    expect(dragSplineHandle(points, 0, 'in', [4, -3]).refused).toEqual([
      'first fit point has no in-handle to drag',
    ]);
    expect(dragSplineHandle(points, 3, 'out', [4, -3]).refused).toEqual([
      'last fit point has no out-handle to drag',
    ]);
  });

  test('lockDirection takes magnitude from projection, lockMagnitude keeps length', () => {
    const { points } = defaultSplineHandles(FIT);
    // Point 1 out-handle points +x; drag diagonally, keep +x direction.
    const lockedDir = dragSplineHandle(points, 1, 'out', [19, 30], { lockDirection: true });
    expect(closeVec(lockedDir.points[1]?.handleOut as SplineHandleVec2, [9, 0])).toBe(true);
    const outVec = points[1]?.handleOut as SplineHandleVec2;
    const magnitude = Math.hypot(outVec[0], outVec[1]);
    const lockedMag = dragSplineHandle(points, 1, 'out', [10, 38], { lockMagnitude: true });
    const handle = lockedMag.points[1]?.handleOut as SplineHandleVec2;
    expect(Math.abs(Math.hypot(...handle) - magnitude)).toBeLessThan(1e-9);
    expect(closeVec(handle, [0, magnitude])).toBe(true);
    // Direction-locked drag behind the point is refused, input unchanged.
    const reversed = dragSplineHandle(points, 1, 'out', [5, 8], { lockDirection: true });
    expect(reversed.refused.length).toBe(1);
    expect(closeVec(reversed.points[1]?.handleOut as SplineHandleVec2, [20 / 6, 0])).toBe(true);
  });

  test('snapAngleDeg snaps direction to the step, magnitude preserved', () => {
    const { points } = defaultSplineHandles(FIT);
    const result = dragSplineHandle(points, 1, 'out', [20, 11], { snapAngleDeg: 15 });
    const handle = result.points[1]?.handleOut as SplineHandleVec2;
    const angle = (Math.atan2(handle[1], handle[0]) * 180) / Math.PI;
    expect(Math.abs(angle - 15)).toBeLessThan(1e-9);
    expect(Math.abs(Math.hypot(...handle) - Math.hypot(10, 3))).toBeLessThan(1e-9);
    expect(dragSplineHandle(points, 1, 'out', [20, 11], { snapAngleDeg: 0 }).refused.length).toBe(
      1,
    );
  });

  test('mode conversion re-couples: symmetric averages, smooth aligns', () => {
    const corner: SplineFitPoint[] = [
      { point: [0, 0], handleOut: [4, 0] },
      { point: [10, 0], handleIn: [-2, 2], handleOut: [6, 0], mode: 'broken' },
      { point: [20, 0], handleIn: [-4, 0] },
    ];
    const symmetric = setSplineHandleMode(corner, 1, 'symmetric').points[1];
    const mean = (Math.hypot(-2, 2) + 6) / 2;
    expect(closeVec(symmetric?.handleOut as SplineHandleVec2, [mean, 0])).toBe(true);
    expect(closeVec(symmetric?.handleIn as SplineHandleVec2, [-mean, 0])).toBe(true);

    const smooth = setSplineHandleMode(corner, 1, 'smooth').points[1];
    const inH = smooth?.handleIn as SplineHandleVec2;
    const outH = smooth?.handleOut as SplineHandleVec2;
    // Directions exactly opposite, magnitudes preserved.
    expect(Math.abs(inH[0] * outH[1] - inH[1] * outH[0])).toBeLessThan(1e-9);
    expect(inH[0] * outH[0] + inH[1] * outH[1]).toBeLessThan(0);
    expect(Math.abs(Math.hypot(...inH) - Math.hypot(-2, 2))).toBeLessThan(1e-9);
    expect(Math.abs(Math.hypot(...outH) - 6)).toBeLessThan(1e-9);
  });

  test('geometry reports endpoints, magnitude and angle; spans use handle endpoints', () => {
    const { points } = defaultSplineHandles(FIT);
    const geometry = splineHandleGeometry(points);
    expect(geometry.length).toBe(6);
    const out1 = geometry.find((g) => g.index === 1 && g.side === 'out');
    expect(closeVec(out1?.endpoint as SplineHandleVec2, [10 + 20 / 6, 8])).toBe(true);
    expect(Math.abs((out1?.magnitude ?? 0) - 20 / 6)).toBeLessThan(1e-9);
    expect(Math.abs(out1?.angleDeg ?? 99)).toBeLessThan(1e-9);
    const spans = splineSpans(points);
    expect(spans.length).toBe(3);
    expect(closeVec(spans[0]?.controlIn as SplineHandleVec2, [10 - 20 / 6, 8])).toBe(true);
  });

  test('dragging a handle moves the sampled curve toward the drag', () => {
    const { points } = defaultSplineHandles(FIT);
    const before = sampleSplineWithHandles(points, 8).sampled;
    const dragged = dragSplineHandle(points, 1, 'out', [10, 24]).points;
    const after = sampleSplineWithHandles(dragged, 8).sampled;
    // First sample of the span leaving point 1 rises; fit points fixed.
    expect((after[9]?.[1] ?? 0) > (before[9]?.[1] ?? 0)).toBe(true);
    expect(closeVec(after[8] as SplineHandleVec2, [10, 8])).toBe(true);
  });

  test('invalid input refused by name, never approximated', () => {
    expect(defaultSplineHandles([[0, 0]]).refused).toEqual([
      'spline needs at least two fit points',
    ]);
    expect(
      defaultSplineHandles([
        [0, 0],
        [0, 0],
      ]).refused,
    ).toEqual(['fit points 0 and 1 coincide']);
    const { points } = defaultSplineHandles(FIT);
    expect(dragSplineHandle(points, 9, 'out', [0, 0]).refused).toEqual([
      'fit point index 9 is out of range',
    ]);
    expect(dragSplineHandle(points, 1, 'out', [10, 8]).refused).toEqual([
      'drag would make the handle zero-length',
    ]);
    expect(dragSplineHandle(points, 1, 'out', [Number.NaN, 0]).refused).toEqual([
      'drag target has non-finite coordinates',
    ]);
    expect(sampleSplineWithHandles(points, 0).refused.length).toBe(1);
  });
});
