import { describe, expect, test } from 'bun:test';
import { evaluatePrimitiveNode } from '../../../packages/client/src/lib/blender/geometry-nodes/evaluate-primitive-node';
import type { GeometryValue } from '../../../packages/client/src/lib/blender/geometry-nodes/geometry-node-catalogue';

const inputs = {
  scalar: (_name: string, fallback = 0) => fallback,
  vector: (_name: string, fallback: [number, number, number] = [0, 0, 0]) => fallback,
};

describe('evaluatePrimitiveNode', () => {
  test('non-primitive node types fall through as null', () => {
    expect(evaluatePrimitiveNode('joinGeometry', inputs)).toBeNull();
    expect(evaluatePrimitiveNode('unknown', inputs)).toBeNull();
  });

  test('cube produces a mesh geometry', () => {
    const out = evaluatePrimitiveNode('cube', inputs);
    const mesh = out?.Mesh as GeometryValue;
    expect(mesh.mesh.vertices.length).toBeGreaterThan(0);
    expect(mesh.mesh.faces.length).toBeGreaterThan(0);
  });

  test('points honours count and spacing, ids are sequential', () => {
    const out = evaluatePrimitiveNode('points', {
      scalar: (name, fallback = 0) => (name === 'Count' ? 3 : fallback),
      vector: (name, fallback = [0, 0, 0]) => (name === 'Spacing' ? [2, 0, 0] : fallback),
    });
    const points = out?.Points as GeometryValue;
    expect(points.mesh.vertices).toEqual([
      [0, 0, 0],
      [2, 0, 0],
      [4, 0, 0],
    ]);
    expect(points.attributes.id?.values).toEqual([0, 1, 2]);
  });
});
