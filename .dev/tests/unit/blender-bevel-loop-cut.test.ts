import { describe, expect, test } from 'bun:test';
import { applyMeshOperator } from '../../../packages/client/src/lib/blender/apply-mesh-operator';
import { meshEdges } from '../../../packages/client/src/lib/blender/mesh-operators';
import { meshStatistics } from '../../../packages/client/src/lib/blender/mesh-statistics';
import { primitiveMesh } from '../../../packages/client/src/lib/blender/primitive-mesh';

const cube = primitiveMesh('cube');

describe('bevelEdges', () => {
  test('single edge chamfer is manifold with analytic volume', () => {
    const result = applyMeshOperator(cube, {
      type: 'bevelEdges',
      edges: [[5, 6]],
      width: 0.1,
    });
    const stats = meshStatistics(result);
    expect(stats.vertices).toBe(10);
    expect(stats.faces).toBe(7);
    expect(stats.nonManifoldEdges).toBe(0);
    expect(stats.looseVertices).toBe(0);
    expect(stats.volume).toBeCloseTo(0.995, 9);
  });

  test('all edges with segments stays manifold and rounds volume up', () => {
    const flat = applyMeshOperator(cube, {
      type: 'bevelEdges',
      edges: meshEdges(cube),
      width: 0.1,
    });
    const round = applyMeshOperator(cube, {
      type: 'bevelEdges',
      edges: meshEdges(cube),
      width: 0.1,
      segments: 4,
    });
    expect(meshStatistics(flat).nonManifoldEdges).toBe(0);
    expect(meshStatistics(round).nonManifoldEdges).toBe(0);
    expect(meshStatistics(round).volume).toBeGreaterThan(meshStatistics(flat).volume);
    expect(meshStatistics(round).volume).toBeLessThan(1);
  });

  test('adjacent edges meet at a miter seam', () => {
    const result = applyMeshOperator(cube, {
      type: 'bevelEdges',
      edges: [
        [5, 6],
        [6, 7],
      ],
      width: 0.1,
      segments: 2,
    });
    expect(meshStatistics(result).nonManifoldEdges).toBe(0);
  });

  test('clamp overlap caps width at half the shortest adjoining edge', () => {
    const result = applyMeshOperator(cube, {
      type: 'bevelEdges',
      edges: meshEdges(cube),
      width: 10,
    });
    expect(meshStatistics(result).nonManifoldEdges).toBe(0);
    expect(meshStatistics(result).volume).toBeGreaterThan(0);
  });

  test('rejects empty selection and non-manifold edges', () => {
    expect(() => applyMeshOperator(cube, { type: 'bevelEdges', edges: [], width: 0.1 })).toThrow();
    expect(() =>
      applyMeshOperator(primitiveMesh('plane'), {
        type: 'bevelEdges',
        edges: [[0, 1]],
        width: 0.1,
      }),
    ).toThrow(/not manifold/);
  });
});

describe('loopCut', () => {
  test('closed loop around the cube preserves volume and manifold', () => {
    const result = applyMeshOperator(cube, { type: 'loopCut', edge: [1, 5] });
    const stats = meshStatistics(result);
    expect(stats.vertices).toBe(12);
    expect(stats.faces).toBe(10);
    expect(stats.nonManifoldEdges).toBe(0);
    expect(stats.volume).toBeCloseTo(1, 9);
  });

  test('multiple cuts and slide factor place vertices analytically', () => {
    const triple = applyMeshOperator(cube, { type: 'loopCut', edge: [1, 5], cuts: 3 });
    expect(meshStatistics(triple).faces).toBe(18);
    const slid = applyMeshOperator(cube, { type: 'loopCut', edge: [1, 5], factor: 0.25 });
    for (const vertex of slid.vertices.slice(8)) expect(vertex[2]).toBeCloseTo(-0.25, 9);
  });

  test('open strip across a plane and a cylinder ring', () => {
    const plane = applyMeshOperator(primitiveMesh('plane'), {
      type: 'loopCut',
      edge: [0, 1],
      cuts: 2,
    });
    expect(meshStatistics(plane).faces).toBe(3);
    const cylinder = applyMeshOperator(primitiveMesh('cylinder'), {
      type: 'loopCut',
      edge: [0, 24],
    });
    expect(meshStatistics(cylinder).nonManifoldEdges).toBe(0);
  });

  test('rejects a seed that is not an edge', () => {
    expect(() => applyMeshOperator(cube, { type: 'loopCut', edge: [0, 6] })).toThrow();
  });
});
