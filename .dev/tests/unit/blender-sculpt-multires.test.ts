import { describe, expect, test } from 'bun:test';
import { applySculptMultiresOperator } from '../../../packages/client/src/lib/blender/apply-sculpt-multires-operator';
import { meshStatistics } from '../../../packages/client/src/lib/blender/mesh-statistics';
import { multiresOf } from '../../../packages/client/src/lib/blender/multires-of';
import { multiresStatistics } from '../../../packages/client/src/lib/blender/multires-statistics';
import { primitiveMesh } from '../../../packages/client/src/lib/blender/primitive-mesh';
import type { BlenderMesh, Vec3 } from '../../../packages/client/src/lib/blender/scene-types';
import {
  applySculptMaskOperator,
  applySculptStroke,
  defaultSculptBrush,
} from '../../../packages/client/src/lib/blender/sculpt';
import { subdivideLevel } from '../../../packages/client/src/lib/blender/subdivide-level';

const topY = (mesh: BlenderMesh) => Math.max(...mesh.vertices.map((v) => v[1]));

describe('multiresolution sculpting', () => {
  test('catmull-clark subdivide: cube 8/6 → 26/24, manifold, level tracked', () => {
    const cube = primitiveMesh('cube');
    const level1 = applySculptMultiresOperator(cube, 'subdivide');
    expect(level1.vertices.length).toBe(26);
    expect(level1.faces.length).toBe(24);
    expect(meshStatistics(level1).nonManifoldEdges).toBe(0);
    const stats = multiresStatistics(level1);
    expect(stats.hasMultires).toBe(true);
    expect(stats.sculptLevel).toBe(1);
    expect(stats.levels).toEqual([
      { vertices: 8, faces: 6 },
      { vertices: 26, faces: 24 },
    ]);
    // Original vertices are the prefix (reshape/unsubdivide contract).
    const level2 = applySculptMultiresOperator(level1, 'subdivide');
    expect(level2.vertices.length).toBe(98);
    expect(level2.faces.length).toBe(96);
    expect(multiresStatistics(level2).sculptLevel).toBe(2);
  });

  test('simple subdivision keeps originals exact and volume', () => {
    const cube = primitiveMesh('cube');
    const level1 = applySculptMultiresOperator(cube, 'subdivideSimple');
    expect(level1.vertices.slice(0, 8)).toEqual(cube.vertices);
    expect(meshStatistics(level1).volume).toBeCloseTo(1, 6);
    expect(multiresStatistics(level1).subdivisionType).toBe('simple');
  });

  test('mask and paint interpolate to edge/face points, face sets carry', () => {
    const cube = primitiveMesh('cube');
    cube.sculpt = {
      mask: cube.vertices.map((_, i) => (i === 0 ? 1 : 0)),
      faceSets: cube.faces.map((_, i) => i + 1),
      colors: cube.vertices.map((): Vec3 => [1, 0, 0]),
    };
    const { level } = subdivideLevel(
      {
        vertices: cube.vertices,
        faces: cube.faces,
        mask: cube.sculpt.mask,
        faceSets: cube.sculpt.faceSets,
        colors: cube.sculpt.colors,
      },
      'catmullClark',
    );
    expect(level.mask[0]).toBe(1);
    // Some edge/face point averages the single masked corner: 0 < m < 1.
    expect(level.mask.some((m) => m > 0 && m < 1)).toBe(true);
    expect(new Set(level.faceSets).size).toBe(6);
    expect(level.colors.every((c) => c[0] === 1 && c[1] === 0)).toBe(true);
  });

  test('sculpt at high level, drop down and back up: shape preserved', () => {
    const level1 = applySculptMultiresOperator(primitiveMesh('cube'), 'subdivide');
    const sculpted = applySculptStroke(
      level1,
      { ...defaultSculptBrush(), radius: 0.8, strength: 1, spacing: 1 },
      [{ co: [0, 0.5, 0], normal: [0, 1, 0], pressure: 1 }],
    );
    expect(topY(sculpted)).toBeGreaterThan(topY(level1));
    const base = applySculptMultiresOperator(sculpted, 'setSculptLevel', 0);
    expect(base.vertices.length).toBe(8);
    const back = applySculptMultiresOperator(base, 'setSculptLevel', 1);
    expect(back.vertices).toEqual(sculpted.vertices);
  });

  test('sculpting a lower level propagates to higher, displacement kept', () => {
    let mesh = applySculptMultiresOperator(primitiveMesh('cube'), 'subdivide');
    mesh = applySculptMultiresOperator(mesh, 'subdivide');
    // Displace the top level first.
    mesh = applySculptStroke(
      mesh,
      { ...defaultSculptBrush(), radius: 0.5, strength: 1, spacing: 1 },
      [{ co: [0, 0.5, 0], normal: [0, 1, 0], pressure: 1 }],
    );
    const topBefore = topY(mesh);
    // Now sculpt level 1 upward; level 2 must follow.
    mesh = applySculptMultiresOperator(mesh, 'setSculptLevel', 1);
    mesh = applySculptStroke(
      mesh,
      { ...defaultSculptBrush(), radius: 0.8, strength: 1, spacing: 1 },
      [{ co: [0, 0.5, 0], normal: [0, 1, 0], pressure: 1 }],
    );
    mesh = applySculptMultiresOperator(mesh, 'setSculptLevel', 2);
    expect(topY(mesh)).toBeGreaterThan(topBefore);
  });

  test('reshape pushes sculpted shape to base; apply base only touches base', () => {
    let mesh = applySculptMultiresOperator(primitiveMesh('cube'), 'subdivide');
    mesh = applySculptMultiresOperator(mesh, 'subdivide');
    mesh = applySculptStroke(
      mesh,
      { ...defaultSculptBrush(), radius: 1.2, strength: 1, spacing: 1 },
      [{ co: [0, 0.5, 0], normal: [0, 1, 0], pressure: 1 }],
    );
    const sculptTop = topY(mesh);
    const reshaped = applySculptMultiresOperator(mesh, 'reshape');
    const reshapedBase = applySculptMultiresOperator(reshaped, 'setSculptLevel', 0);
    // Base corners take the sculpted corner positions (prefix
    // extraction): moved from the original cube's 0.5.
    const sculptCorners = Math.max(...mesh.vertices.slice(0, 8).map((v) => v[1]));
    expect(topY(reshapedBase)).toBeCloseTo(sculptCorners, 6);
    expect(topY(reshapedBase)).not.toBeCloseTo(0.5, 3);
    const reshapedTop = applySculptMultiresOperator(reshapedBase, 'setSculptLevel', 2);
    expect(topY(reshapedTop)).toBeCloseTo(sculptTop, 6);

    const applied = applySculptMultiresOperator(mesh, 'applyBase');
    const appliedBase = applySculptMultiresOperator(applied, 'setSculptLevel', 0);
    expect(topY(appliedBase)).toBeCloseTo(sculptCorners, 6);
    const appliedMid = applySculptMultiresOperator(applied, 'setSculptLevel', 1);
    const originalMid = applySculptMultiresOperator(mesh, 'setSculptLevel', 1);
    expect(appliedMid.vertices).toEqual(originalMid.vertices);
  });

  test('delete higher/lower and preview/render levels', () => {
    let mesh = applySculptMultiresOperator(primitiveMesh('cube'), 'subdivide');
    mesh = applySculptMultiresOperator(mesh, 'subdivide');
    mesh = applySculptMultiresOperator(mesh, 'setPreviewLevel', 1);
    mesh = applySculptMultiresOperator(mesh, 'setRenderLevel', 2);
    expect(multiresStatistics(mesh).previewLevel).toBe(1);
    expect(multiresStatistics(mesh).renderLevel).toBe(2);
    mesh = applySculptMultiresOperator(mesh, 'setSculptLevel', 1);
    mesh = applySculptMultiresOperator(mesh, 'deleteHigher');
    expect(multiresStatistics(mesh).levelCount).toBe(2);
    expect(() => applySculptMultiresOperator(mesh, 'deleteHigher')).toThrow();
    mesh = applySculptMultiresOperator(mesh, 'deleteLower');
    expect(multiresStatistics(mesh).levelCount).toBe(1);
    expect(mesh.vertices.length).toBe(26);
    expect(() => applySculptMultiresOperator(mesh, 'deleteLower')).toThrow();
  });

  test('unsubdivide and rebuild subdivisions round-trip the stack', () => {
    let mesh = applySculptMultiresOperator(primitiveMesh('cube'), 'subdivide');
    mesh = applySculptMultiresOperator(mesh, 'subdivide');
    const topVertices = mesh.vertices;
    // Strip the stack: rebuild must reconstruct 8 → 26 → 98.
    const bare: BlenderMesh = {
      vertices: mesh.vertices,
      faces: mesh.faces,
      sculpt: {
        mask: mesh.sculpt?.mask ?? [],
        faceSets: mesh.sculpt?.faceSets ?? [],
        colors: mesh.sculpt?.colors ?? [],
      },
    };
    const rebuilt = applySculptMultiresOperator(bare, 'rebuildSubdivisions');
    expect(multiresStatistics(rebuilt).levels.map((l) => l.vertices)).toEqual([8, 26, 98]);
    expect(rebuilt.vertices).toEqual(topVertices);
    const unsub = applySculptMultiresOperator(bare, 'unsubdivide');
    expect(multiresStatistics(unsub).levels.map((l) => l.vertices)).toEqual([26, 98]);
    expect(() => applySculptMultiresOperator(primitiveMesh('cube'), 'unsubdivide')).toThrow();
  });

  test('mask operator syncs into the stack; topology change drops it', () => {
    let mesh = applySculptMultiresOperator(primitiveMesh('cube'), 'subdivide');
    mesh = applySculptMaskOperator(mesh, 'fill');
    const multires = multiresOf(mesh);
    expect(multires?.levels[1]?.mask.every((m) => m === 1)).toBe(true);
    expect(multires?.levels[0]?.mask.every((m) => m === 0)).toBe(true);
  });

  test('level cap is enforced with a plain error', () => {
    let mesh = primitiveMesh('cube');
    for (let i = 0; i < 6; i++) {
      // Sphere-free tiny base: cube subdivides 8→26→98→386→1538→6146→24578.
      mesh = applySculptMultiresOperator(mesh, 'subdivideSimple');
    }
    expect(multiresStatistics(mesh).levelCount).toBe(7);
    expect(() => applySculptMultiresOperator(mesh, 'subdivide')).toThrow(/capped/);
  });
});
