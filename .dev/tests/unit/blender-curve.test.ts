import { describe, expect, test } from 'bun:test';
import { applyCurveOperator } from '../../../packages/client/src/lib/blender/apply-curve-operator';
import { curveLength } from '../../../packages/client/src/lib/blender/curve-length';
import { curveStatistics } from '../../../packages/client/src/lib/blender/curve-statistics';
import { defaultCurve } from '../../../packages/client/src/lib/blender/default-curve';
import { evaluateCurveMesh } from '../../../packages/client/src/lib/blender/evaluate-curve-mesh';
import { meshStatistics } from '../../../packages/client/src/lib/blender/mesh-statistics';
import { sampleSpline } from '../../../packages/client/src/lib/blender/sample-spline';
import type { BlenderCurvePoint, Vec3 } from '../../../packages/client/src/lib/blender/scene-types';

const polyPoint = (co: Vec3): BlenderCurvePoint => ({
  co,
  handleType: 'vector',
  radius: 1,
  tilt: 0,
  weight: 1,
});

describe('curve evaluation', () => {
  test('straight bezier has exact length and tube volume', () => {
    const curve = defaultCurve('bezier');
    expect(curveLength(curve)).toBeCloseTo(2, 9);
    curve.bevelDepth = 0.1;
    const mesh = evaluateCurveMesh(curve);
    expect(mesh).not.toBeNull();
    const stats = meshStatistics(mesh as NonNullable<typeof mesh>);
    // 20-gon ring approximation of pi r^2 L.
    expect(stats.volume).toBeGreaterThan(0.98 * Math.PI * 0.01 * 2);
    expect(stats.volume).toBeLessThan(Math.PI * 0.01 * 2);
    expect(stats.nonManifoldEdges).toBe(0);
  });

  test('circle preset is a closed manifold tube', () => {
    const curve = defaultCurve('circle');
    expect(curveLength(curve)).toBeGreaterThan(5.8);
    expect(curveLength(curve)).toBeLessThan(2 * Math.PI);
    const mesh = evaluateCurveMesh(curve);
    const stats = meshStatistics(mesh as NonNullable<typeof mesh>);
    expect(stats.nonManifoldEdges).toBe(0);
    expect(stats.volume).toBeGreaterThan(0);
  });

  test('nurbs endpoint interpolation reaches both ends', () => {
    const curve = defaultCurve('nurbs');
    const samples = sampleSpline(curve.splines[0] as NonNullable<(typeof curve.splines)[0]>, 12);
    expect(samples[0]?.co[0]).toBeCloseTo(-1.5, 6);
    expect(samples[samples.length - 1]?.co[0]).toBeCloseTo(1.5, 6);
    expect(curveLength(curve)).toBeGreaterThan(3);
  });

  test('nurbs weight pulls the curve toward the control point', () => {
    const light = defaultCurve('nurbs');
    const heavy = structuredClone(light);
    (heavy.splines[0]?.points[1] as BlenderCurvePoint).weight = 10;
    const lightSamples = sampleSpline(
      light.splines[0] as NonNullable<(typeof light.splines)[0]>,
      24,
    );
    const heavySamples = sampleSpline(
      heavy.splines[0] as NonNullable<(typeof heavy.splines)[0]>,
      24,
    );
    const maxZ = (samples: typeof lightSamples) => Math.max(...samples.map((s) => s.co[2]));
    expect(maxZ(heavySamples)).toBeGreaterThan(maxZ(lightSamples));
  });

  test('extruded cyclic square and concave L have exact volumes', () => {
    const square = defaultCurve('poly');
    const spline = square.splines[0] as NonNullable<(typeof square.splines)[0]>;
    spline.cyclic = true;
    spline.points = [
      polyPoint([-1, 0, -1]),
      polyPoint([1, 0, -1]),
      polyPoint([1, 0, 1]),
      polyPoint([-1, 0, 1]),
    ];
    square.extrudeDepth = 0.5;
    const squareStats = meshStatistics(
      evaluateCurveMesh(square) as NonNullable<ReturnType<typeof evaluateCurveMesh>>,
    );
    expect(squareStats.volume).toBeCloseTo(2, 9);
    expect(squareStats.nonManifoldEdges).toBe(0);

    const ell = defaultCurve('poly');
    const ellSpline = ell.splines[0] as NonNullable<(typeof ell.splines)[0]>;
    ellSpline.cyclic = true;
    ellSpline.points = [
      polyPoint([0, 0, 0]),
      polyPoint([2, 0, 0]),
      polyPoint([2, 0, 1]),
      polyPoint([1, 0, 1]),
      polyPoint([1, 0, 2]),
      polyPoint([0, 0, 2]),
    ];
    ell.extrudeDepth = 1;
    expect(
      meshStatistics(evaluateCurveMesh(ell) as NonNullable<ReturnType<typeof evaluateCurveMesh>>)
        .volume,
    ).toBeCloseTo(3, 9);
  });

  test('unbevelled open curve evaluates to no mesh but reports length', () => {
    const curve = defaultCurve('bezier');
    expect(evaluateCurveMesh(curve)).toBeNull();
    const stats = curveStatistics(curve);
    expect(stats.length).toBeCloseTo(2, 9);
    expect(stats.evaluatedFaces).toBe(0);
  });

  test('point radius scales the tube', () => {
    const curve = defaultCurve('bezier');
    curve.bevelDepth = 0.1;
    const base = meshStatistics(
      evaluateCurveMesh(curve) as NonNullable<ReturnType<typeof evaluateCurveMesh>>,
    ).volume;
    const doubled = applyCurveOperator(curve, {
      type: 'setPointRadius',
      splineIndex: 0,
      pointIndex: 0,
      radius: 2,
    });
    const withRadius = applyCurveOperator(doubled, {
      type: 'setPointRadius',
      splineIndex: 0,
      pointIndex: 1,
      radius: 2,
    });
    const volume = meshStatistics(
      evaluateCurveMesh(withRadius) as NonNullable<ReturnType<typeof evaluateCurveMesh>>,
    ).volume;
    expect(volume).toBeCloseTo(base * 4, 6);
  });
});

describe('curve operators', () => {
  test('subdivide preserves bezier shape and length', () => {
    const curve = defaultCurve('circle');
    const before = curveLength(curve);
    const subdivided = applyCurveOperator(curve, { type: 'subdivide', splineIndex: 0 });
    expect(subdivided.splines[0]?.points.length).toBe(8);
    // de Casteljau split is shape-exact; sampled length differs only
    // because each half-segment now gets the full resolution.
    expect(curveLength(subdivided)).toBeCloseTo(before, 2);
  });

  test('switch direction, toggle cyclic, extrude and delete points', () => {
    let curve = defaultCurve('poly');
    curve = applyCurveOperator(curve, { type: 'extrudePoint', splineIndex: 0, offset: [1, 0, 1] });
    expect(curve.splines[0]?.points.length).toBe(4);
    expect(curve.splines[0]?.points[3]?.co).toEqual([2, 0, 1]);
    curve = applyCurveOperator(curve, { type: 'switchDirection', splineIndex: 0 });
    expect(curve.splines[0]?.points[0]?.co).toEqual([2, 0, 1]);
    curve = applyCurveOperator(curve, { type: 'toggleCyclic', splineIndex: 0 });
    expect(curve.splines[0]?.cyclic).toBe(true);
    expect(() =>
      applyCurveOperator(curve, { type: 'extrudePoint', splineIndex: 0, offset: [1, 0, 0] }),
    ).toThrow('cyclic');
    curve = applyCurveOperator(curve, { type: 'deletePoint', splineIndex: 0, pointIndex: 0 });
    expect(curve.splines[0]?.points.length).toBe(3);
  });

  test('convert spline type and handle type materialise handles', () => {
    let curve = defaultCurve('bezier');
    curve = applyCurveOperator(curve, {
      type: 'setHandleType',
      splineIndex: 0,
      pointIndex: 0,
      handleType: 'free',
    });
    expect(curve.splines[0]?.points[0]?.handleRight).toBeDefined();
    curve = applyCurveOperator(curve, {
      type: 'convertSplineType',
      splineIndex: 0,
      splineType: 'nurbs',
    });
    expect(curve.splines[0]?.type).toBe('nurbs');
    expect(curve.splines[0]?.order).toBe(2);
  });

  test('add and delete splines with guards', () => {
    let curve = defaultCurve('bezier');
    curve = applyCurveOperator(curve, { type: 'addSpline', splineType: 'poly' });
    expect(curve.splines.length).toBe(2);
    curve = applyCurveOperator(curve, { type: 'deleteSpline', splineIndex: 1 });
    expect(curve.splines.length).toBe(1);
    expect(() => applyCurveOperator(curve, { type: 'deleteSpline', splineIndex: 0 })).toThrow(
      'at least one spline',
    );
  });
});
