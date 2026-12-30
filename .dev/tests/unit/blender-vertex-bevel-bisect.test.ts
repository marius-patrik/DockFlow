import { describe, expect, test } from 'bun:test';
import { applyMeshOperator } from '../../../packages/client/src/lib/blender/apply-mesh-operator';
import { meshStatistics } from '../../../packages/client/src/lib/blender/mesh-statistics';
import { primitiveMesh } from '../../../packages/client/src/lib/blender/primitive-mesh';
import type { BlenderMesh } from '../../../packages/client/src/lib/blender/scene-types';

const cube = primitiveMesh('cube');

describe('bevelVertices', () => {
  test('single cube corner truncates with analytic volume', () => {
    const result = applyMeshOperator(cube, {
      type: 'bevelVertices',
      vertexIndices: [6],
      width: 0.1,
    });
    const stats = meshStatistics(result);
    expect(stats.vertices).toBe(10);
    expect(stats.faces).toBe(7);
    expect(stats.nonManifoldEdges).toBe(0);
    expect(stats.looseVertices).toBe(0);
    // Removed tetrahedron: 0.1^3 / 6.
    expect(stats.volume).toBeCloseTo(1 - 0.001 / 6, 9);
  });

  test('segments round the cap back toward the vertex', () => {
    const flat = applyMeshOperator(cube, {
      type: 'bevelVertices',
      vertexIndices: [6],
      width: 0.2,
    });
    const round = applyMeshOperator(cube, {
      type: 'bevelVertices',
      vertexIndices: [6],
      width: 0.2,
      segments: 4,
    });
    expect(meshStatistics(round).nonManifoldEdges).toBe(0);
    expect(meshStatistics(round).volume).toBeGreaterThan(meshStatistics(flat).volume);
    expect(meshStatistics(round).volume).toBeLessThan(1);
  });

  test('all cube vertices bevel together, clamp keeps points apart', () => {
    const result = applyMeshOperator(cube, {
      type: 'bevelVertices',
      vertexIndices: [0, 1, 2, 3, 4, 5, 6, 7],
      width: 10,
    });
    const stats = meshStatistics(result);
    expect(stats.vertices).toBe(24);
    expect(stats.faces).toBe(14);
    expect(stats.nonManifoldEdges).toBe(0);
    expect(stats.volume).toBeGreaterThan(0);
    expect(stats.volume).toBeLessThan(1);
  });

  test('boundary corner of a plane bevels to a pentagon', () => {
    const result = applyMeshOperator(primitiveMesh('plane'), {
      type: 'bevelVertices',
      vertexIndices: [0],
      width: 0.1,
    });
    expect(result.faces).toHaveLength(1);
    expect(result.faces[0]).toHaveLength(5);
    expect(meshStatistics(result).area).toBeCloseTo(0.995, 9);
  });

  test('rejects empty selection and open fans', () => {
    expect(() =>
      applyMeshOperator(cube, { type: 'bevelVertices', vertexIndices: [], width: 0.1 }),
    ).toThrow();
    const open: BlenderMesh = {
      vertices: cube.vertices,
      faces: cube.faces.filter((_, i) => i !== 1),
    };
    expect(() =>
      applyMeshOperator(open, { type: 'bevelVertices', vertexIndices: [6], width: 0.1 }),
    ).toThrow(/open fan/);
  });
});

describe('bisect', () => {
  test('cut only inserts the loop and keeps both halves', () => {
    const result = applyMeshOperator(cube, {
      type: 'bisect',
      point: [0, 0, 0],
      normal: [1, 0, 0],
    });
    const stats = meshStatistics(result);
    expect(stats.vertices).toBe(12);
    expect(stats.faces).toBe(10);
    expect(stats.nonManifoldEdges).toBe(0);
    expect(stats.volume).toBeCloseTo(1, 9);
  });

  test('clear outer with fill halves the cube watertight', () => {
    const result = applyMeshOperator(cube, {
      type: 'bisect',
      point: [0, 0, 0],
      normal: [1, 0, 0],
      clearOuter: true,
    });
    const stats = meshStatistics(result);
    expect(stats.nonManifoldEdges).toBe(0);
    expect(stats.volume).toBeCloseTo(0.5, 9);
    expect(Math.max(...result.vertices.map((v) => v[0]))).toBeCloseTo(0, 9);
  });

  test('diagonal plane clear inner keeps the positive half', () => {
    const result = applyMeshOperator(cube, {
      type: 'bisect',
      point: [0, 0, 0],
      normal: [1, 1, 1],
      clearInner: true,
    });
    const stats = meshStatistics(result);
    expect(stats.nonManifoldEdges).toBe(0);
    expect(stats.volume).toBeCloseTo(0.5, 9);
  });

  test('fill off leaves the cut open', () => {
    const result = applyMeshOperator(cube, {
      type: 'bisect',
      point: [0, 0, 0],
      normal: [0, 0, 1],
      clearOuter: true,
      fill: false,
    });
    expect(meshStatistics(result).faces).toBe(5);
    expect(meshStatistics(result).nonManifoldEdges).toBe(4);
    expect(meshStatistics(result).volume).toBeCloseTo(0.5, 9);
  });

  test('offset plane and rejection cases', () => {
    const result = applyMeshOperator(cube, {
      type: 'bisect',
      point: [0.25, 0, 0],
      normal: [2, 0, 0],
      clearOuter: true,
    });
    expect(meshStatistics(result).volume).toBeCloseTo(0.75, 9);
    expect(() =>
      applyMeshOperator(cube, { type: 'bisect', point: [5, 0, 0], normal: [1, 0, 0] }),
    ).toThrow(/does not cut/);
    expect(() =>
      applyMeshOperator(cube, {
        type: 'bisect',
        point: [0, 0, 0],
        normal: [1, 0, 0],
        clearInner: true,
        clearOuter: true,
      }),
    ).toThrow(/both/);
  });
});

describe('loopCut smoothness/even/flipped', () => {
  test('even keeps constant distance, flipped measures from the far side', () => {
    // Stretch one vertical edge to length 2; the rest stay length 1.
    const stretched: BlenderMesh = {
      vertices: cube.vertices.map((v, i) => (i === 5 ? [v[0], v[1], 1.5] : [...v]) as typeof v),
      faces: cube.faces.map((f) => [...f]),
    };
    const even = applyMeshOperator(stretched, {
      type: 'loopCut',
      edge: [1, 5],
      factor: 0.25,
      even: true,
    });
    for (const vertex of even.vertices.slice(8)) expect(vertex[2]).toBeCloseTo(0, 9);
    const flipped = applyMeshOperator(stretched, {
      type: 'loopCut',
      edge: [1, 5],
      factor: 0.25,
      even: true,
      flipped: true,
    });
    const heights = flipped.vertices.slice(8).map((v) => v[2]);
    expect(Math.max(...heights)).toBeCloseTo(1, 9);
    expect(meshStatistics(flipped).nonManifoldEdges).toBe(0);
  });

  test('smoothness pulls the cut loop in on a cylinder', () => {
    const cylinder = primitiveMesh('cylinder');
    const plain = applyMeshOperator(cylinder, { type: 'loopCut', edge: [0, 24] });
    const smooth = applyMeshOperator(cylinder, {
      type: 'loopCut',
      edge: [0, 24],
      smoothness: 1,
    });
    const radius = (mesh: BlenderMesh) =>
      Math.max(...mesh.vertices.slice(cylinder.vertices.length).map((v) => Math.hypot(v[0], v[1])));
    expect(radius(smooth)).toBeLessThan(radius(plain));
    expect(meshStatistics(smooth).nonManifoldEdges).toBe(0);
  });
});
