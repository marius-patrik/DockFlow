import { describe, expect, test } from 'bun:test';
import { applyMeshOperator } from '../../../packages/client/src/lib/blender/apply-mesh-operator';
import { meshStatistics } from '../../../packages/client/src/lib/blender/mesh-statistics';
import { primitiveMesh } from '../../../packages/client/src/lib/blender/primitive-mesh';

const cube = primitiveMesh('cube');

describe('knifeCut', () => {
  test('edge-to-edge cut across the top face splits it, neighbours watertight', () => {
    const result = applyMeshOperator(cube, {
      type: 'knifeCut',
      points: [
        [-0.5, 0.5, 0],
        [0.5, 0.5, 0],
      ],
      viewDirection: [0, -1, 0],
    });
    const stats = meshStatistics(result);
    // Top face -> 2 quads, left/right faces gain the edge midpoint,
    // front/back/bottom untouched.
    expect(stats.vertices).toBe(10);
    expect(stats.faces).toBe(7);
    expect(stats.nonManifoldEdges).toBe(0);
    expect(stats.looseVertices).toBe(0);
    expect(stats.volume).toBeCloseTo(1, 9);
    expect(stats.area).toBeCloseTo(6, 9);
  });

  test('occlusion keeps the bottom face whole, cutThrough cuts it too', () => {
    const occluded = applyMeshOperator(cube, {
      type: 'knifeCut',
      points: [
        [-0.5, 0.5, 0],
        [0.5, 0.5, 0],
      ],
      viewDirection: [0, -1, 0],
    });
    expect(meshStatistics(occluded).faces).toBe(7);
    const through = applyMeshOperator(cube, {
      type: 'knifeCut',
      points: [
        [-0.5, 0.5, 0],
        [0.5, 0.5, 0],
      ],
      viewDirection: [0, -1, 0],
      cutThrough: true,
    });
    const stats = meshStatistics(through);
    expect(stats.vertices).toBe(12);
    expect(stats.faces).toBe(8);
    expect(stats.nonManifoldEdges).toBe(0);
    expect(stats.volume).toBeCloseTo(1, 9);
  });

  test('interior endpoints fan their face, chord becomes an edge', () => {
    const result = applyMeshOperator(primitiveMesh('plane'), {
      type: 'knifeCut',
      points: [
        [-0.25, 0, 0],
        [0.25, 0, 0],
      ],
      viewDirection: [0, -1, 0],
    });
    const stats = meshStatistics(result);
    expect(stats.vertices).toBe(6);
    expect(stats.faces).toBe(6);
    expect(stats.area).toBeCloseTo(1, 9);
    const hasChord = result.faces.some((face) => face.includes(4) && face.includes(5));
    expect(hasChord).toBe(true);
  });

  test('path across two faces cuts both, shared edge point inserted once', () => {
    const result = applyMeshOperator(cube, {
      type: 'knifeCut',
      points: [
        [0, 0.5, -0.25],
        [0, 0.25, 0.5],
      ],
      viewDirection: [0, -1, -1],
    });
    const stats = meshStatistics(result);
    expect(stats.vertices).toBe(11);
    expect(stats.nonManifoldEdges).toBe(0);
    expect(stats.volume).toBeCloseTo(1, 9);
    expect(stats.area).toBeCloseTo(6, 9);
  });

  test('closed square loop on the top face stays manifold', () => {
    const result = applyMeshOperator(cube, {
      type: 'knifeCut',
      points: [
        [-0.25, 0.5, -0.25],
        [0.25, 0.5, -0.25],
        [0.25, 0.5, 0.25],
        [-0.25, 0.5, 0.25],
        [-0.25, 0.5, -0.25],
      ],
      viewDirection: [0, -1, 0],
    });
    const stats = meshStatistics(result);
    expect(stats.nonManifoldEdges).toBe(0);
    expect(stats.volume).toBeCloseTo(1, 9);
    expect(stats.area).toBeCloseTo(6, 9);
    expect(stats.faces).toBeGreaterThan(6);
  });

  test('midpoint snap lands the endpoint on the edge midpoint', () => {
    const result = applyMeshOperator(cube, {
      type: 'knifeCut',
      points: [
        [-0.48, 0.5, 0.06],
        [0.5, 0.5, 0],
      ],
      viewDirection: [0, -1, 0],
      snap: 'midpoint',
      snapDistance: 0.2,
    });
    expect(
      result.vertices.some(
        (v) => Math.abs(v[0] + 0.5) < 1e-9 && Math.abs(v[1] - 0.5) < 1e-9 && Math.abs(v[2]) < 1e-9,
      ),
    ).toBe(true);
    expect(meshStatistics(result).nonManifoldEdges).toBe(0);
  });

  test('axis cut constrains the segment to the axis', () => {
    const result = applyMeshOperator(primitiveMesh('plane'), {
      type: 'knifeCut',
      points: [
        [-0.5, 0, 0],
        [0.5, 0, 0.3],
      ],
      viewDirection: [0, -1, 0],
      axis: 0,
    });
    // Endpoint projected to z = 0, so the cut is the straight midline.
    const stats = meshStatistics(result);
    expect(stats.faces).toBe(2);
    expect(stats.area).toBeCloseTo(1, 9);
  });

  test('angle snap rotates the segment onto the increment', () => {
    const result = applyMeshOperator(primitiveMesh('plane'), {
      type: 'knifeCut',
      points: [
        [-0.5, 0, 0],
        [0.5, 0, 0.1],
      ],
      viewDirection: [0, -1, 0],
      angleSnapDegrees: 45,
    });
    // 5.7 degrees snaps to 0: straight midline, two quads.
    expect(meshStatistics(result).faces).toBe(2);
  });

  test('view direction derives from the face under the first point', () => {
    const result = applyMeshOperator(cube, {
      type: 'knifeCut',
      points: [
        [-0.5, 0.5, 0],
        [0.5, 0.5, 0],
      ],
    });
    expect(meshStatistics(result).faces).toBe(7);
  });

  test('rejects degenerate and missing paths', () => {
    expect(() => applyMeshOperator(cube, { type: 'knifeCut', points: [[0, 0.5, 0]] })).toThrow(
      /at least two/,
    );
    expect(() =>
      applyMeshOperator(cube, {
        type: 'knifeCut',
        points: [
          [5, 5, 5],
          [6, 5, 5],
        ],
        viewDirection: [0, -1, 0],
      }),
    ).toThrow(/does not intersect/);
  });
});
