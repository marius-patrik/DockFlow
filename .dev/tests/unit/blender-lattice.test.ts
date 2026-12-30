import { describe, expect, test } from 'bun:test';
import { applyLatticeOperator } from '../../../packages/client/src/lib/blender/apply-lattice-operator';
import { defaultLattice } from '../../../packages/client/src/lib/blender/default-lattice';
import { evaluateLatticePoint } from '../../../packages/client/src/lib/blender/evaluate-lattice-point';
import { evaluateModifiers } from '../../../packages/client/src/lib/blender/evaluate-modifiers';
import { inverseTransformPoint } from '../../../packages/client/src/lib/blender/inverse-transform-point';
import { latticeAxisWeights } from '../../../packages/client/src/lib/blender/lattice-axis-weights';
import { latticeDeformMesh } from '../../../packages/client/src/lib/blender/lattice-deform-mesh';
import { latticePointIndex } from '../../../packages/client/src/lib/blender/lattice-point-index';
import { latticeStatistics } from '../../../packages/client/src/lib/blender/lattice-statistics';
import { primitiveMesh } from '../../../packages/client/src/lib/blender/primitive-mesh';
import type {
  BlenderLattice,
  BlenderObject,
  LatticeInterpolation,
  Vec3,
} from '../../../packages/client/src/lib/blender/scene-types';
import { transformPoint } from '../../../packages/client/src/lib/blender/transform-point';

const close = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) < eps;
const vecClose = (a: Vec3, b: Vec3, eps = 1e-9) =>
  a.every((value, axis) => close(value, b[axis] as number, eps));

function latticeObject(lattice: BlenderLattice, patch: Partial<BlenderObject> = {}): BlenderObject {
  return {
    id: 'lattice-1',
    name: 'Lattice',
    kind: 'lattice',
    lattice,
    transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    color: '#8a8f98',
    visible: true,
    ...patch,
  };
}

function cubeObject(patch: Partial<BlenderObject> = {}): BlenderObject {
  return {
    id: 'cube-1',
    name: 'Cube',
    kind: 'primitive',
    primitive: 'cube',
    transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    color: '#8a8f98',
    visible: true,
    ...patch,
  };
}

function linearLattice(resolution = 2): BlenderLattice {
  let lattice = defaultLattice();
  lattice = applyLatticeOperator(lattice, { type: 'setResolution', axis: 'u', count: resolution });
  lattice = applyLatticeOperator(lattice, { type: 'setResolution', axis: 'v', count: resolution });
  lattice = applyLatticeOperator(lattice, { type: 'setResolution', axis: 'w', count: resolution });
  for (const axis of ['u', 'v', 'w'] as const) {
    lattice = applyLatticeOperator(lattice, {
      type: 'setInterpolation',
      axis,
      interpolation: 'linear',
    });
  }
  return lattice;
}

describe('lattice axis weights', () => {
  test('weights sum to 1 for every interpolation type', () => {
    for (const interpolation of ['linear', 'cardinal', 'bspline'] as LatticeInterpolation[]) {
      for (const t of [0, 0.13, 0.5, 0.87, 1]) {
        const sum = latticeAxisWeights(5, interpolation, t).reduce((acc, [, w]) => acc + w, 0);
        expect(close(sum, 1, 1e-12)).toBe(true);
      }
    }
  });

  test('cardinal interpolates control points, bspline smooths inside', () => {
    // At t for point 2 of 5 (x = 2 exactly) cardinal is a delta.
    const cardinal = latticeAxisWeights(5, 'cardinal', 0.5);
    expect(cardinal).toEqual([[2, 1]]);
    // B-spline at the same spot spreads 1/6, 4/6, 1/6.
    const bspline = new Map(latticeAxisWeights(5, 'bspline', 0.5));
    expect(close(bspline.get(1) as number, 1 / 6, 1e-12)).toBe(true);
    expect(close(bspline.get(2) as number, 4 / 6, 1e-12)).toBe(true);
    expect(close(bspline.get(3) as number, 1 / 6, 1e-12)).toBe(true);
  });
});

describe('lattice deformation', () => {
  test('identity grid with linear interpolation leaves the mesh unchanged', () => {
    const lattice = latticeObject(linearLattice(3));
    const cube = cubeObject();
    const mesh = primitiveMesh('cube');
    const deformed = latticeDeformMesh(
      mesh,
      lattice,
      { object: cube, objects: [cube, lattice] },
      1,
    );
    deformed.vertices.forEach((vertex, index) => {
      expect(vecClose(vertex, mesh.vertices[index] as Vec3)).toBe(true);
    });
  });

  test('moving the top layer lifts only the top vertices (2x2x2 linear)', () => {
    let data = linearLattice(2);
    // Raise every v=1 point by 0.5 in Y.
    data = {
      ...data,
      points: data.points.map((point, index) => {
        const v = Math.floor(index / data.resolutionU) % data.resolutionV;
        return v === 1 ? ([point[0], point[1] + 0.5, point[2]] as Vec3) : point;
      }),
    };
    const lattice = latticeObject(data);
    const cube = cubeObject();
    const deformed = latticeDeformMesh(
      primitiveMesh('cube'),
      lattice,
      { object: cube, objects: [cube, lattice] },
      1,
    );
    for (const vertex of deformed.vertices) {
      // Cube corners sit at y = -0.5 (bottom, unmoved) or y = 1 (top).
      expect(close(vertex[1], vertex[1] < 0 ? -0.5 : 1)).toBe(true);
    }
    expect(deformed.vertices.some((vertex) => close(vertex[1], 1))).toBe(true);
  });

  test('strength blends between original and deformed', () => {
    let data = linearLattice(2);
    const topIndex = latticePointIndex(data, 1, 1, 1);
    data = applyLatticeOperator(data, {
      type: 'movePoint',
      pointIndex: topIndex,
      co: [0.5, 1.5, 0.5],
    });
    const lattice = latticeObject(data);
    const cube = cubeObject();
    const mesh = { vertices: [[0.5, 0.5, 0.5]] as Vec3[], faces: [] };
    const half = latticeDeformMesh(mesh, lattice, { object: cube, objects: [cube, lattice] }, 0.5);
    expect(vecClose(half.vertices[0] as Vec3, [0.5, 1, 0.5])).toBe(true);
    const zero = latticeDeformMesh(mesh, lattice, { object: cube, objects: [cube, lattice] }, 0);
    expect(vecClose(zero.vertices[0] as Vec3, [0.5, 0.5, 0.5])).toBe(true);
  });

  test('outside vertices stay put unless useOutside extrapolates', () => {
    let data = linearLattice(2);
    data = {
      ...data,
      points: data.points.map((point) => [point[0], point[1] + 1, point[2]] as Vec3),
    };
    const cube = cubeObject();
    const mesh = { vertices: [[2, 0, 0]] as Vec3[], faces: [] };
    const inside = latticeDeformMesh(
      mesh,
      latticeObject(data),
      { object: cube, objects: [cube, latticeObject(data)] },
      1,
    );
    expect(vecClose(inside.vertices[0] as Vec3, [2, 0, 0])).toBe(true);
    const outsideData = applyLatticeOperator(data, { type: 'setUseOutside', useOutside: true });
    const outside = latticeDeformMesh(
      mesh,
      latticeObject(outsideData),
      { object: cube, objects: [cube, latticeObject(outsideData)] },
      1,
    );
    expect(vecClose(outside.vertices[0] as Vec3, [2, 1, 0])).toBe(true);
  });

  test('lattice transform places the box in the world', () => {
    // Identity lattice scaled x2 and shifted +10 in X: a cube at the
    // same place deforms to itself; a cube at the origin is outside.
    const data = linearLattice(2);
    const lattice = latticeObject(data, {
      transform: { position: [10, 0, 0], rotation: [0, 0, 0], scale: [2, 2, 2] },
    });
    const shiftedCube = cubeObject({
      transform: { position: [10, 0, 0], rotation: [0, 0, 0], scale: [2, 2, 2] },
    });
    const mesh = primitiveMesh('cube');
    const deformed = latticeDeformMesh(
      mesh,
      lattice,
      { object: shiftedCube, objects: [shiftedCube, lattice] },
      1,
    );
    deformed.vertices.forEach((vertex, index) => {
      expect(vecClose(vertex, mesh.vertices[index] as Vec3)).toBe(true);
    });
    const originCube = cubeObject();
    const untouched = latticeDeformMesh(
      mesh,
      lattice,
      { object: originCube, objects: [originCube, lattice] },
      1,
    );
    untouched.vertices.forEach((vertex, index) => {
      expect(vecClose(vertex, mesh.vertices[index] as Vec3)).toBe(true);
    });
  });

  test('transformPoint and inverseTransformPoint round-trip with rotation', () => {
    const transform = {
      position: [3, -2, 5] as Vec3,
      rotation: [0.4, -0.7, 1.1] as Vec3,
      scale: [2, 0.5, 3] as Vec3,
    };
    const point: Vec3 = [0.25, -0.5, 0.75];
    const roundTrip = inverseTransformPoint(transform, transformPoint(transform, point));
    expect(vecClose(roundTrip, point, 1e-12)).toBe(true);
  });

  test('modifier stack evaluates lattice with scene context, no-op without', () => {
    let data = linearLattice(2);
    data = {
      ...data,
      points: data.points.map((point) => [point[0] * 2, point[1], point[2]] as Vec3),
    };
    const lattice = latticeObject(data);
    const cube = cubeObject();
    const modifier = {
      id: 'lat',
      name: 'Lattice',
      showViewport: true,
      showRender: true,
      type: 'lattice' as const,
      latticeId: lattice.id,
      strength: 1,
    };
    const mesh = primitiveMesh('cube');
    const deformed = evaluateModifiers(mesh, [modifier], {
      object: cube,
      objects: [cube, lattice],
    });
    // X doubled: corners at x = +-1.
    expect(deformed.vertices.every((vertex) => close(Math.abs(vertex[0]), 1))).toBe(true);
    const noContext = evaluateModifiers(mesh, [modifier]);
    noContext.vertices.forEach((vertex, index) => {
      expect(vecClose(vertex, mesh.vertices[index] as Vec3)).toBe(true);
    });
  });
});

describe('lattice operators', () => {
  test('setResolution resamples and preserves the identity grid', () => {
    const grown = applyLatticeOperator(linearLattice(2), {
      type: 'setResolution',
      axis: 'u',
      count: 5,
    });
    expect(grown.resolutionU).toBe(5);
    expect(grown.points.length).toBe(5 * 2 * 2);
    expect(latticeStatistics(grown).maxDisplacement).toBeLessThan(1e-12);
    const wide = applyLatticeOperator(linearLattice(2), {
      type: 'setResolution',
      axis: 'u',
      count: 64,
    });
    const huge = applyLatticeOperator(wide, { type: 'setResolution', axis: 'v', count: 64 });
    expect(huge.points.length).toBe(64 * 64 * 2);
    expect(() =>
      applyLatticeOperator(huge, { type: 'setResolution', axis: 'w', count: 64 }),
    ).toThrow();
  });

  test('resampling preserves a deformed shape at sample points', () => {
    let data = linearLattice(2);
    const index = latticePointIndex(data, 1, 1, 1);
    data = applyLatticeOperator(data, {
      type: 'movePoint',
      pointIndex: index,
      co: [0.5, 1.5, 0.5],
    });
    const before = evaluateLatticePoint(data, 1, 1, 1);
    const grown = applyLatticeOperator(data, { type: 'setResolution', axis: 'v', count: 3 });
    const after = evaluateLatticePoint(grown, 1, 1, 1);
    expect(vecClose(before, after)).toBe(true);
    expect(latticeStatistics(grown).maxDisplacement).toBeGreaterThan(0.9);
  });

  test('mirrorPoints flips the grid and resetPoints restores rest', () => {
    let data = linearLattice(3);
    const index = latticePointIndex(data, 2, 1, 1);
    data = applyLatticeOperator(data, { type: 'movePoint', pointIndex: index, co: [0.9, 0, 0] });
    const mirrored = applyLatticeOperator(data, { type: 'mirrorPoints', axis: 'u' });
    const mirroredIndex = latticePointIndex(mirrored, 0, 1, 1);
    expect(vecClose(mirrored.points[mirroredIndex] as Vec3, [-0.9, 0, 0])).toBe(true);
    const reset = applyLatticeOperator(mirrored, { type: 'resetPoints' });
    expect(latticeStatistics(reset).maxDisplacement).toBeLessThan(1e-12);
    expect(() =>
      applyLatticeOperator(data, { type: 'movePoint', pointIndex: 999, co: [0, 0, 0] }),
    ).toThrow();
  });
});
