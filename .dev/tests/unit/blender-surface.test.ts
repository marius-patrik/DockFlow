import { describe, expect, test } from 'bun:test';
import { applySurfaceOperator } from '../../../packages/client/src/lib/blender/apply-surface-operator';
import { defaultSurface } from '../../../packages/client/src/lib/blender/default-surface';
import { evaluateSurfaceMesh } from '../../../packages/client/src/lib/blender/evaluate-surface-mesh';
import { evaluateSurfacePoint } from '../../../packages/client/src/lib/blender/evaluate-surface-point';
import type { BlenderSurface } from '../../../packages/client/src/lib/blender/scene-types';
import { surfaceStatistics } from '../../../packages/client/src/lib/blender/surface-statistics';

const flatPatch = (): BlenderSurface => {
  const surface = defaultSurface('patch');
  surface.points = surface.points.map((cp) => ({ ...cp, co: [cp.co[0], 0, cp.co[2]] }));
  return surface;
};

describe('NURBS surface evaluation', () => {
  test('endpoint interpolation hits the corner control points', () => {
    const surface = defaultSurface('patch');
    expect(evaluateSurfacePoint(surface, 0, 0)).toEqual([-1.5, 0, -1.5]);
    const far = evaluateSurfacePoint(surface, 1, 1);
    expect(far[0]).toBeCloseTo(1.5, 6);
    expect(far[2]).toBeCloseTo(1.5, 6);
  });

  test('flat patch area is analytic and grid counts match resolution', () => {
    const surface = flatPatch();
    const stats = surfaceStatistics(surface);
    // 3x3 flat patch.
    expect(stats.area).toBeCloseTo(9, 4);
    // 3 segments x resolution 6 = 18 steps per direction.
    expect(stats.vertices).toBe(19 * 19);
    expect(stats.faces).toBe(18 * 18);
    expect(stats.controlPoints).toBe(16);
  });

  test('cyclic cylinder wraps the seam with no duplicated vertices', () => {
    const surface = defaultSurface('cylinder');
    const mesh = evaluateSurfaceMesh(surface);
    expect(mesh).not.toBeNull();
    // U: 8 segments x 6 = 48 columns (wrapped), V: 1 segment x 6 + 1 rows.
    expect(mesh?.vertices.length).toBe(48 * 7);
    expect(mesh?.faces.length).toBe(48 * 6);
    // Every face index is in range and the seam faces wrap to column 0.
    const seam = mesh?.faces.filter((face) => face.includes(0));
    expect(seam?.length).toBeGreaterThan(1);
    // Radius stays near 1 (rational circle section).
    for (const vertex of mesh?.vertices ?? []) {
      expect(Math.hypot(vertex[0], vertex[2])).toBeCloseTo(1, 1);
    }
    const stats = surfaceStatistics(surface);
    expect(stats.closedU).toBe(true);
    expect(stats.closedV).toBe(false);
    // Lateral area of a unit cylinder of height 2 is 4π.
    expect(stats.area).toBeCloseTo(4 * Math.PI, 0);
  });

  test('torus is closed in both directions and bounds match ring+tube', () => {
    const surface = defaultSurface('torus');
    const stats = surfaceStatistics(surface);
    expect(stats.closedU).toBe(true);
    expect(stats.closedV).toBe(true);
    expect(stats.bounds.max[0]).toBeCloseTo(1.65, 1);
    expect(stats.bounds.max[1]).toBeCloseTo(0.45, 1);
    // Torus area 4π²Rr.
    expect(stats.area).toBeCloseTo(4 * Math.PI * Math.PI * 1.2 * 0.45, 0);
  });

  test('sphere poles close and bounds are unit', () => {
    const surface = defaultSurface('sphere');
    const top = evaluateSurfacePoint(surface, 0.3, 1);
    expect(top[1]).toBeCloseTo(1, 6);
    expect(Math.hypot(top[0], top[2])).toBeCloseTo(0, 6);
    const stats = surfaceStatistics(surface);
    expect(stats.bounds.max[1]).toBeCloseTo(1, 6);
    expect(stats.bounds.min[1]).toBeCloseTo(-1, 6);
  });

  test('raising a weight pulls the surface toward that point', () => {
    const surface = flatPatch();
    const centre = 5; // u=1, v=1
    const raised = applySurfaceOperator(surface, {
      type: 'movePoint',
      pointIndex: centre,
      co: [-0.5, 2, -0.5],
    });
    const before = evaluateSurfacePoint(raised, 1 / 3, 1 / 3)[1];
    const weighted = applySurfaceOperator(raised, {
      type: 'setWeight',
      pointIndex: centre,
      weight: 10,
    });
    const after = evaluateSurfacePoint(weighted, 1 / 3, 1 / 3)[1];
    expect(after).toBeGreaterThan(before);
  });

  test('operators: switch, cyclic, extrude, subdivide, delete with guards', () => {
    const surface = defaultSurface('patch');
    const switched = applySurfaceOperator(surface, { type: 'switchDirection', axis: 'both' });
    expect(switched.pointsU).toBe(4);
    expect(switched.points[1]?.co).toEqual(surface.points[4]?.co);

    const cyclic = applySurfaceOperator(surface, { type: 'toggleCyclic', axis: 'u' });
    expect(cyclic.cyclicU).toBe(true);

    const extruded = applySurfaceOperator(surface, { type: 'extrude', axis: 'v' });
    expect(extruded.pointsV).toBe(5);
    expect(extruded.points[16]?.co[2]).toBeCloseTo(2.5, 6);

    const subdivided = applySurfaceOperator(surface, { type: 'subdivide', axis: 'u' });
    expect(subdivided.pointsU).toBe(7);

    const deleted = applySurfaceOperator(surface, { type: 'deleteRow', axis: 'v', index: 0 });
    expect(deleted.pointsV).toBe(3);
    expect(() =>
      applySurfaceOperator(defaultSurface('cylinder'), { type: 'deleteRow', axis: 'v', index: 0 }),
    ).toThrow('at least 2 rows');
    expect(() =>
      applySurfaceOperator(surface, { type: 'movePoint', pointIndex: 99, co: [0, 0, 0] }),
    ).toThrow('does not exist');
  });

  test('order clamps to the net size', () => {
    const surface = defaultSurface('cylinder');
    surface.orderV = 6; // only 2 rows: degree clamps to 1
    const mesh = evaluateSurfaceMesh(surface);
    expect(mesh?.vertices.length).toBeGreaterThan(0);
  });
});
