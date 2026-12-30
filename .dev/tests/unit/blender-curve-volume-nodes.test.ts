import { describe, expect, test } from 'bun:test';
import {
  bezierSegment,
  cubeVolume,
  curveArc,
  curveCircle,
  curveLine,
  curveSpiral,
  curveStar,
  curveToPoints,
  distributePointsInVolume,
  gridInfo,
  offsetPointInCurve,
  pointsToVolume,
  quadraticBezier,
  resampleCurve,
  sampleCurve,
  sampleGrid,
  setCurveRadius,
  setCurveTilt,
  setGridTransform,
  splineLength,
  splineParameter,
  trimCurve,
} from '../../../packages/client/src/lib/blender/curve-volume-nodes';

describe('curve primitives', () => {
  test('line, circle, arc, star, spiral geometry', () => {
    const line = curveLine([0, 0, 0], [3, 4, 0]);
    expect(line.ok && splineLength(line.value)).toBeCloseTo(5);

    const circle = curveCircle(2, 64);
    expect(circle.ok && circle.value.cyclic).toBe(true);
    // Polygon perimeter approaches 2πr from below.
    expect(circle.ok && splineLength(circle.value)).toBeGreaterThan(12.5);
    expect(circle.ok && splineLength(circle.value)).toBeLessThan(2 * Math.PI * 2);

    const arc = curveArc(1, 0, Math.PI, 32);
    expect(arc.ok && splineLength(arc.value)).toBeCloseTo(Math.PI, 2);
    expect(arc.ok && arc.value.points[0]).toEqual([1, 0, 0]);

    const star = curveStar(5, 0.5, 1);
    expect(star.ok && star.value.points.length).toBe(10);
    expect(star.ok && star.value.cyclic).toBe(true);

    const spiral = curveSpiral({
      startRadius: 0,
      endRadius: 1,
      height: 2,
      rotations: 1,
      resolution: 16,
    });
    expect(spiral.ok && spiral.value.points[0]).toEqual([0, 0, 0]);
    expect(spiral.ok && spiral.value.points[16]?.[2]).toBe(2);
  });

  test('bézier endpoints and midpoint are exact', () => {
    const cubic = bezierSegment([0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0], 2);
    expect(cubic.ok && cubic.value.points[0]).toEqual([0, 0, 0]);
    expect(cubic.ok && cubic.value.points[2]).toEqual([1, 0, 0]);
    expect(cubic.ok && cubic.value.points[1]?.[1]).toBeCloseTo(0.75);

    const quad = quadraticBezier([0, 0, 0], [1, 2, 0], [2, 0, 0], 2);
    expect(quad.ok && quad.value.points[1]).toEqual([1, 1, 0]);
  });

  test('degenerate primitives refuse by name', () => {
    expect(curveCircle(-1, 8)).toMatchObject({ ok: false, issues: [{ code: 'negative-radius' }] });
    expect(curveCircle(1, 0)).toMatchObject({
      ok: false,
      issues: [{ code: 'resolution-out-of-range' }],
    });
    expect(curveLine([0, 0, Number.NaN], [1, 0, 0])).toMatchObject({
      ok: false,
      issues: [{ code: 'non-finite-point' }],
    });
  });
});

describe('curve operations', () => {
  const line = curveLine([0, 0, 0], [10, 0, 0]);
  if (!line.ok) throw new Error('line fixture');

  test('resample by count and by length is arc-length uniform', () => {
    const byCount = resampleCurve(line.value, { count: 6 });
    expect(byCount.ok && byCount.value.points.map((p) => p[0])).toEqual([0, 2, 4, 6, 8, 10]);
    const byLength = resampleCurve(line.value, { length: 3 });
    expect(byLength.ok && byLength.value.points.length).toBe(4);
    expect(resampleCurve(line.value, { length: 0 })).toMatchObject({
      ok: false,
      issues: [{ code: 'count-out-of-range' }],
    });
  });

  test('cyclic resample wraps without duplicating the closing point', () => {
    const circle = curveCircle(1, 4);
    if (!circle.ok) throw new Error('circle fixture');
    const resampled = resampleCurve(circle.value, { count: 4 });
    expect(resampled.ok && resampled.value.points.length).toBe(4);
    expect(resampled.ok && resampled.value.cyclic).toBe(true);
    // First and last points differ (no duplicated closure).
    expect(resampled.ok && resampled.value.points[0]).not.toEqual(
      resampled.ok && resampled.value.points[3],
    );
  });

  test('trim, sample, parameter and length agree', () => {
    const trimmed = trimCurve(line.value, 0.2, 0.8, 3);
    for (const [i, x] of [2, 4, 6, 8].entries())
      expect(trimmed.ok && trimmed.value.points[i]?.[0]).toBeCloseTo(x);
    expect(trimCurve(line.value, 0.8, 0.2)).toMatchObject({
      ok: false,
      issues: [{ code: 'trim-range-invalid' }],
    });

    const sample = sampleCurve(line.value, 0.25);
    expect(sample.ok && sample.value.position).toEqual([2.5, 0, 0]);
    expect(sample.ok && sample.value.tangent).toEqual([1, 0, 0]);
    expect(sample.ok && sample.value.length).toBe(2.5);
    expect(sampleCurve(line.value, 1.5)).toMatchObject({
      ok: false,
      issues: [{ code: 'factor-out-of-range' }],
    });

    const bent = bezierSegment([0, 0, 0], [0, 0, 0], [10, 0, 0], [10, 0, 0], 2);
    if (!bent.ok) throw new Error('bent fixture');
    const params = splineParameter(bent.value);
    expect(params[0]).toBe(0);
    expect(params[params.length - 1]).toBeCloseTo(1);
  });

  test('set radius/tilt, curve to points, offset point', () => {
    const radius = setCurveRadius(line.value, [0.5, 2]);
    expect(radius.ok && radius.value.radius).toEqual([0.5, 2]);
    const refused = setCurveRadius(line.value, -1);
    expect(refused.ok).toBe(false);
    expect(!refused.ok && refused.issues.map((i) => i.code)).toEqual([
      'negative-radius',
      'negative-radius',
    ]);
    const tilt = setCurveTilt(line.value, 0.3);
    expect(tilt.ok && tilt.value.tilt).toEqual([0.3, 0.3]);

    const points = curveToPoints(radius.ok ? radius.value : line.value);
    expect(points.ok && points.value).toEqual([
      { position: [0, 0, 0], radius: 0.5 },
      { position: [10, 0, 0], radius: 2 },
    ]);

    expect(offsetPointInCurve(line.value, 0, 1)).toMatchObject({ ok: true, value: 1 });
    expect(offsetPointInCurve(line.value, 1, 1)).toMatchObject({
      ok: false,
      issues: [{ code: 'index-out-of-range' }],
    });
    const circle = curveCircle(1, 4);
    if (!circle.ok) throw new Error('circle fixture');
    expect(offsetPointInCurve(circle.value, 3, 2)).toMatchObject({ ok: true, value: 1 });
    expect(offsetPointInCurve(circle.value, 0, -1)).toMatchObject({ ok: true, value: 3 });
  });
});

describe('volume nodes', () => {
  test('cube volume, grid info, sample grid, transform', () => {
    const cube = cubeVolume({ min: [-1, -1, -1], max: [1, 1, 1], density: 0.5, voxelSize: 0.5 });
    if (!cube.ok) throw new Error('cube fixture');
    expect(cube.value.resolution).toEqual([4, 4, 4]);
    const info = gridInfo(cube.value);
    expect(info.valueMean).toBeCloseTo(0.5);
    expect(info.activeCells).toBe(64);
    expect(info.max).toEqual([1, 1, 1]);
    expect(sampleGrid(cube.value, [0, 0, 0])).toBeCloseTo(0.5);
    expect(sampleGrid(cube.value, [10, 0, 0])).toBe(0);

    const moved = setGridTransform(cube.value, [10, 0, 0], 2);
    expect(moved.ok && moved.value.voxelSize).toBe(1);
    expect(moved.ok && sampleGrid(moved.value, [10, 0, 0])).toBeCloseTo(0.5);
    expect(setGridTransform(cube.value, [0, 0, 0], 0)).toMatchObject({
      ok: false,
      issues: [{ code: 'scale-invalid' }],
    });
  });

  test('points to volume splats falloff density, trilinear between cells', () => {
    const volume = pointsToVolume({ points: [[0, 0, 0]], radius: 1, voxelSize: 0.1 });
    if (!volume.ok) throw new Error('volume fixture');
    const centre = sampleGrid(volume.value, [0, 0, 0]);
    const edge = sampleGrid(volume.value, [0.9, 0, 0]);
    expect(centre).toBeGreaterThan(0.8);
    expect(edge).toBeLessThan(centre);
    expect(sampleGrid(volume.value, [5, 0, 0])).toBe(0);
    expect(pointsToVolume({ points: [], radius: 1, voxelSize: 0.5 })).toMatchObject({
      ok: false,
      issues: [{ code: 'empty-curve' }],
    });
  });

  test('distribute points in volume is seeded, bounded and density-weighted', () => {
    const cube = cubeVolume({ min: [0, 0, 0], max: [1, 1, 1], density: 1, voxelSize: 0.25 });
    if (!cube.ok) throw new Error('cube fixture');
    const first = distributePointsInVolume(cube.value, { seed: 7, count: 20 });
    const again = distributePointsInVolume(cube.value, { seed: 7, count: 20 });
    expect(first.ok && first.value.length).toBe(20);
    expect(first).toEqual(again);
    for (const point of first.ok ? first.value : [])
      for (const component of point.position) {
        expect(component).toBeGreaterThanOrEqual(0);
        expect(component).toBeLessThanOrEqual(1);
      }

    const empty = cubeVolume({ min: [0, 0, 0], max: [1, 1, 1], density: 0, voxelSize: 0.5 });
    if (!empty.ok) throw new Error('empty fixture');
    const none = distributePointsInVolume(empty.value, { seed: 1, count: 5 });
    expect(none.ok && none.value).toEqual([]);
  });

  test('oversized grids and bad voxel sizes refuse by name', () => {
    expect(
      cubeVolume({ min: [0, 0, 0], max: [100, 100, 100], density: 1, voxelSize: 0.1 }),
    ).toMatchObject({ ok: false, issues: [{ code: 'grid-too-large' }] });
    expect(cubeVolume({ min: [0, 0, 0], max: [1, 1, 1], density: 1, voxelSize: 0 })).toMatchObject({
      ok: false,
      issues: [{ code: 'voxel-size-invalid' }],
    });
  });
});
