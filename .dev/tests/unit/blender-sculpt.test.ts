import { describe, expect, test } from 'bun:test';
import { meshStatistics } from '../../../packages/client/src/lib/blender/mesh-statistics';
import { primitiveMesh } from '../../../packages/client/src/lib/blender/primitive-mesh';
import type { BlenderMesh, Vec3 } from '../../../packages/client/src/lib/blender/scene-types';
import {
  applySculptFaceSetOperator,
  applySculptFilter,
  applySculptMaskOperator,
  applySculptStroke,
  defaultSculptBrush,
  dynamicTopology,
  resampleStroke,
  sculptFalloffWeight,
  sculptStatistics,
  voxelRemesh,
} from '../../../packages/client/src/lib/blender/sculpt';

const dab = (co: Vec3, normal: Vec3 = [0, 1, 0], pressure = 1) => ({
  co,
  normal,
  pressure,
});

describe('sculpt brushes', () => {
  test('falloff presets: centre 1, rim 0, custom interpolates', () => {
    const brush = defaultSculptBrush();
    expect(sculptFalloffWeight(brush, 0)).toBeCloseTo(1, 6);
    expect(sculptFalloffWeight(brush, 1)).toBeCloseTo(0, 6);
    expect(sculptFalloffWeight({ ...brush, falloff: 'linear' }, 0.5)).toBeCloseTo(0.5, 6);
    expect(
      sculptFalloffWeight({ ...brush, falloff: 'custom', falloffCurve: [1, 0.25, 0] }, 0.5),
    ).toBeCloseTo(0.25, 6);
  });

  test('stroke resampling spaces dabs evenly and keeps endpoints', () => {
    const dabs = resampleStroke([dab([0, 0, 0]), dab([1, 0, 0])], 0.25);
    expect(dabs.length).toBe(5);
    expect(dabs[0]?.co[0]).toBe(0);
    expect(dabs[4]?.co[0]).toBe(1);
    expect(dabs[2]?.co[0]).toBeCloseTo(0.5, 6);
  });

  test('draw brush raises the top face centre, invert lowers', () => {
    const cube = primitiveMesh('cube');
    const brush = { ...defaultSculptBrush(), radius: 0.8, strength: 1, spacing: 1 };
    const raised = applySculptStroke(cube, brush, [dab([0, 0.5, 0])]);
    const topBefore = Math.max(...cube.vertices.map((v) => v[1]));
    const topAfter = Math.max(...raised.vertices.map((v) => v[1]));
    expect(topAfter).toBeGreaterThan(topBefore);
    const lowered = applySculptStroke(cube, { ...brush, invert: true }, [dab([0, 0.5, 0])]);
    expect(Math.max(...lowered.vertices.map((v) => v[1]))).toBeLessThan(topBefore);
    // Input untouched.
    expect(Math.max(...cube.vertices.map((v) => v[1]))).toBe(topBefore);
  });

  test('mask protects vertices; mask brush paints and erases', () => {
    const cube = primitiveMesh('cube');
    const masked = applySculptStroke(
      cube,
      { ...defaultSculptBrush(), type: 'mask', radius: 2, strength: 1, spacing: 1 },
      [dab([0, 0.5, 0])],
    );
    expect(sculptStatistics(masked).maskCoverage).toBeGreaterThan(0.5);
    const protectedMesh = applySculptStroke(
      masked,
      { ...defaultSculptBrush(), radius: 0.6, strength: 1, spacing: 1 },
      [dab([0, 0.5, 0])],
    );
    const topMasked = Math.max(...masked.vertices.map((v) => v[1]));
    const topProtected = Math.max(...protectedMesh.vertices.map((v) => v[1]));
    expect(topProtected).toBeCloseTo(topMasked, 6);
    const cleared = applySculptMaskOperator(masked, 'clear');
    expect(sculptStatistics(cleared).maskedVertices).toBe(0);
    const inverted = applySculptMaskOperator(cleared, 'invert');
    expect(sculptStatistics(inverted).maskCoverage).toBe(1);
  });

  test('symmetry mirrors the dab across X', () => {
    const sphere = primitiveMesh('sphere');
    const brush = {
      ...defaultSculptBrush(),
      radius: 0.4,
      strength: 1,
      spacing: 1,
      symmetry: [true, false, false] as [boolean, boolean, boolean],
    };
    const result = applySculptStroke(sphere, brush, [dab([0.4, 0.3, 0], [0.8, 0.6, 0])]);
    const moved = result.vertices
      .map((v, i) => ({ v, before: sphere.vertices[i] as Vec3 }))
      .filter(({ v, before }) => Math.hypot(v[0] - before[0], v[1] - before[1]) > 1e-6);
    expect(moved.some(({ before }) => before[0] > 0.15)).toBe(true);
    expect(moved.some(({ before }) => before[0] < -0.15)).toBe(true);
  });

  test('grab moves vertices by the drag delta; smooth reduces a spike', () => {
    const cube = primitiveMesh('cube');
    const grabbed = applySculptStroke(
      cube,
      { ...defaultSculptBrush(), type: 'grab', radius: 2, strength: 1, spacing: 1 },
      [{ ...dab([0, 0.5, 0]), delta: [0.5, 0, 0] as Vec3 }],
    );
    expect(Math.max(...grabbed.vertices.map((v) => v[0]))).toBeGreaterThan(0.5);
    const spiked = applySculptStroke(
      primitiveMesh('sphere'),
      { ...defaultSculptBrush(), radius: 0.3, strength: 2, spacing: 1 },
      [dab([0, 0.5, 0])],
    );
    const spikeHeight = Math.max(...spiked.vertices.map((v) => v[1]));
    const smoothed = applySculptFilter(spiked, 'smooth', 1, 5);
    expect(Math.max(...smoothed.vertices.map((v) => v[1]))).toBeLessThan(spikeHeight);
  });

  test('paint brush colours vertices; face-set brush assigns faces', () => {
    const cube = primitiveMesh('cube');
    const painted = applySculptStroke(
      cube,
      {
        ...defaultSculptBrush(),
        type: 'paint',
        radius: 2,
        strength: 1,
        spacing: 1,
        color: [1, 0, 0] as Vec3,
      },
      [dab([0, 0.5, 0])],
    );
    expect(sculptStatistics(painted).paintedVertices).toBeGreaterThan(0);
    const faced = applySculptStroke(
      cube,
      { ...defaultSculptBrush(), type: 'faceSet', radius: 0.6, spacing: 1, faceSetId: 3 },
      [dab([0, 0.5, 0])],
    );
    expect(faced.sculpt?.faceSets).toContain(3);
    expect(sculptStatistics(faced).faceSetCount).toBe(1);
  });

  test('face sets by normals give six sets on a cube; expand grows', () => {
    const cube = primitiveMesh('cube');
    const byNormals = applySculptFaceSetOperator(cube, 'byNormals');
    expect(sculptStatistics(byNormals).faceSetCount).toBe(6);
    const expanded = applySculptFaceSetOperator(byNormals, 'expand', { activeId: 1 });
    const count = (m: BlenderMesh) => m.sculpt?.faceSets.filter((id) => id === 1).length ?? 0;
    expect(count(expanded)).toBeGreaterThan(count(byNormals));
  });

  test('inflate filter grows volume; random filter is seed-deterministic', () => {
    const sphere = primitiveMesh('sphere');
    const before = meshStatistics(sphere).volume;
    const inflated = applySculptFilter(sphere, 'inflate', 1, 3);
    expect(meshStatistics(inflated).volume).toBeGreaterThan(before);
    const a = applySculptFilter(sphere, 'random', 1, 2, 42);
    const b = applySculptFilter(sphere, 'random', 1, 2, 42);
    expect(a.vertices).toEqual(b.vertices);
  });

  test('voxel remesh of a cube is a manifold box of the same volume', () => {
    const cube = primitiveMesh('cube');
    const remeshed = voxelRemesh(cube, 0.5);
    const stats = meshStatistics(remeshed);
    expect(stats.nonManifoldEdges).toBe(0);
    expect(stats.volume).toBeCloseTo(meshStatistics(cube).volume, 4);
    expect(remeshed.faces.length).toBe(6 * 4);
  });

  test('dyntopo splits long edges, keeps manifold, interpolates mask', () => {
    const cube = primitiveMesh('cube');
    const masked = applySculptMaskOperator(cube, 'fill');
    const refined = dynamicTopology(masked, [0, 0, 0], 0, 0.6);
    expect(refined.vertices.length).toBeGreaterThan(cube.vertices.length);
    expect(meshStatistics(refined).nonManifoldEdges).toBe(0);
    expect(refined.sculpt?.mask.every((v) => v === 1)).toBe(true);
    expect(refined.sculpt?.mask.length).toBe(refined.vertices.length);
    expect(refined.sculpt?.faceSets.length).toBe(refined.faces.length);
  });
});
