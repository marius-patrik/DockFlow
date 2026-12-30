import { describe, expect, test } from 'bun:test';
import { applySculptHide } from '../../../packages/client/src/lib/blender/apply-sculpt-hide';
import { applySculptMaskBy } from '../../../packages/client/src/lib/blender/apply-sculpt-mask-by';
import { collapseShortEdges } from '../../../packages/client/src/lib/blender/collapse-short-edges';
import { lazyMousePoints } from '../../../packages/client/src/lib/blender/lazy-mouse-points';
import { pointInLasso } from '../../../packages/client/src/lib/blender/point-in-lasso';
import { primitiveMesh } from '../../../packages/client/src/lib/blender/primitive-mesh';
import {
  applySculptFaceSetOperator,
  applySculptStroke,
  defaultSculptBrush,
  type SculptBrush,
  type SculptDab,
  sculptStatistics,
  strokeDabs,
} from '../../../packages/client/src/lib/blender/sculpt';

const brush = (patch: Partial<SculptBrush>): SculptBrush => ({
  ...defaultSculptBrush(),
  radius: 0.5,
  strength: 1,
  spacing: 0.1,
  ...patch,
});
const dab = (x: number, y = 0.5, z = 0, time?: number): SculptDab => ({
  co: [x, y, z],
  normal: [0, 1, 0],
  pressure: 1,
  delta: [0.1, 0, 0],
  ...(time === undefined ? {} : { time }),
});

describe('sculpt stroke methods (slice 18)', () => {
  test('line stroke ignores intermediate detours, curve smooths through points', () => {
    const points = [dab(-0.5), dab(0, 0.5, 0.4), dab(0.5)];
    const line = strokeDabs(brush({ strokeMethod: 'line' }), points);
    expect(line.length).toBe(21);
    expect(Math.max(...line.map((d) => Math.abs(d.co[2])))).toBeLessThan(0.01);
    const curve = strokeDabs(brush({ strokeMethod: 'curve' }), points);
    expect(Math.max(...curve.map((d) => d.co[2]))).toBeGreaterThan(0.2);
    expect(curve[0]?.co[0]).toBeCloseTo(-0.5);
  });

  test('anchored stroke is one dab scaled by drag distance', () => {
    const anchored = strokeDabs(brush({ strokeMethod: 'anchored' }), [dab(0), dab(1)]);
    expect(anchored).toHaveLength(1);
    expect(anchored[0]?.co).toEqual([0, 0.5, 0]);
    expect(anchored[0]?.radiusScale).toBeCloseTo(2);
    const cube = primitiveMesh('cube');
    const sculpted = applySculptStroke(
      cube,
      brush({ type: 'draw', strokeMethod: 'anchored', radius: 0.5 }),
      [dab(0), dab(1)],
    );
    expect(Math.max(...sculpted.vertices.map((v) => v[1]))).toBeGreaterThan(0.5);
  });

  test('airbrush accumulates timed dabs while stationary', () => {
    const still = strokeDabs(brush({ strokeMethod: 'airbrush', spacing: 0.1 }), [
      dab(0, 0.5, 0, 0),
      dab(0, 0.5, 0, 350),
    ]);
    expect(still.length).toBe(4); // 0/100/200/300ms
    const cube = primitiveMesh('cube');
    const once = applySculptStroke(
      cube,
      brush({ type: 'draw', strokeMethod: 'airbrush', radius: 1 }),
      [dab(0, 0.5, 0, 0), dab(0, 0.5, 0, 50)],
    );
    const held = applySculptStroke(
      cube,
      brush({ type: 'draw', strokeMethod: 'airbrush', radius: 1 }),
      [dab(0, 0.5, 0, 0), dab(0, 0.5, 0, 950)],
    );
    expect(Math.max(...held.vertices.map((v) => v[1]))).toBeGreaterThan(
      Math.max(...once.vertices.map((v) => v[1])),
    );
  });

  test('jitter is seeded-deterministic and lazy mouse lags the cursor', () => {
    const points = [dab(-0.5), dab(0), dab(0.5)];
    const a = strokeDabs(brush({ jitter: 0.5, seed: 7 }), points);
    const b = strokeDabs(brush({ jitter: 0.5, seed: 7 }), points);
    const c = strokeDabs(brush({ jitter: 0.5, seed: 8 }), points);
    expect(a.map((d) => d.co)).toEqual(b.map((d) => d.co));
    expect(a.map((d) => d.co)).not.toEqual(c.map((d) => d.co));
    const lazy = lazyMousePoints([dab(0), dab(1)], 0.25);
    expect(lazy[1]?.co[0]).toBeCloseTo(0.75);
    expect(lazyMousePoints(points, 0)).toEqual(points);
  });

  test('hardness flattens falloff, pressure toggles gate strength/radius', () => {
    const cube = primitiveMesh('cube');
    const soft = applySculptStroke(cube, brush({ type: 'draw', radius: 1, hardness: 0 }), [dab(0)]);
    const hard = applySculptStroke(cube, brush({ type: 'draw', radius: 1, hardness: 1 }), [dab(0)]);
    const cornerLift = (mesh: typeof cube) =>
      Math.max(...mesh.vertices.filter((v) => v[1] > 0.4).map((v) => v[1]));
    expect(cornerLift(hard)).toBeGreaterThan(cornerLift(soft));
    const light = { ...dab(0), pressure: 0.1 };
    const gated = applySculptStroke(cube, brush({ type: 'draw', radius: 1 }), [light]);
    const ungated = applySculptStroke(
      cube,
      brush({ type: 'draw', radius: 1, pressureStrength: false }),
      [light],
    );
    expect(Math.max(...ungated.vertices.map((v) => v[1]))).toBeGreaterThan(
      Math.max(...gated.vertices.map((v) => v[1])),
    );
  });

  test('symmetry lock prevents crossing the locked plane', () => {
    const cube = primitiveMesh('cube');
    const grabbed = applySculptStroke(
      cube,
      brush({ type: 'grab', radius: 2, symmetryLock: [true, false, false] }),
      [{ ...dab(0), delta: [-2, 0, 0] }],
    );
    // Vertices that started at x=+0.5 clamp at 0 instead of crossing
    // to negative x; the x=-0.5 side moves freely further negative.
    expect(grabbed.vertices.some((v) => v[0] === 0)).toBe(true);
    expect(grabbed.vertices.some((v) => v[0] < -0.01 && v[0] > -0.49)).toBe(false);
    expect(Math.min(...grabbed.vertices.map((v) => v[0]))).toBeLessThan(-0.5);
  });
});

describe('simplify / topology / plane brushes (slice 18)', () => {
  test('collapseShortEdges merges short edges and keeps arrays aligned', () => {
    const dense = applySculptStroke(
      primitiveMesh('cube'),
      brush({ type: 'topology', radius: 2, detailSize: 0.3 }),
      [dab(0)],
    );
    expect(dense.vertices.length).toBe(194);
    expect(dense.sculpt?.mask).toHaveLength(dense.vertices.length);
    const collapsed = collapseShortEdges(dense, [0, 0, 0], 2, 0.35);
    expect(collapsed.vertices.length).toBeLessThan(dense.vertices.length);
    expect(collapsed.sculpt?.mask).toHaveLength(collapsed.vertices.length);
    expect(collapsed.sculpt?.colors).toHaveLength(collapsed.vertices.length);
    expect(collapsed.sculpt?.faceSets).toHaveLength(collapsed.faces.length);
    for (const face of collapsed.faces) expect(new Set(face).size).toBe(face.length);
  });

  test('simplify brush reduces vertex count in radius only', () => {
    const dense = applySculptStroke(
      primitiveMesh('sphere'),
      brush({ type: 'topology', radius: 2, detailSize: 0.2 }),
      [dab(0)],
    );
    const simplified = applySculptStroke(
      dense,
      brush({ type: 'simplify', radius: 2, detailSize: 0.25 }),
      [dab(0)],
    );
    expect(simplified.vertices.length).toBeLessThan(dense.vertices.length);
    expect(simplified.faces.length).toBeGreaterThan(0);
  });

  test('plane brush pulls both sides onto the dab plane', () => {
    const cube = primitiveMesh('cube');
    const planed = applySculptStroke(
      cube,
      brush({ type: 'plane', radius: 0.8, planeOffset: -0.25, strength: 1 }),
      [dab(0)],
    );
    // Top face (y=0.5) lands on plane y=0.25; bottom stays below.
    expect(Math.max(...planed.vertices.map((v) => v[1]))).toBeCloseTo(0.25);
    expect(Math.min(...planed.vertices.map((v) => v[1]))).toBeCloseTo(-0.5);
  });
});

describe('region mask/hide + face-set completion (slice 18)', () => {
  test('box mask selects top half, invert swaps, value scales', () => {
    const cube = primitiveMesh('cube');
    const masked = applySculptMaskBy(cube, 'box');
    expect((masked.sculpt?.mask ?? []).filter((m) => m === 1)).toHaveLength(4);
    const inverted = applySculptMaskBy(cube, 'box', { invert: true, value: 0.5 });
    expect((inverted.sculpt?.mask ?? []).filter((m) => m === 0.5)).toHaveLength(4);
    expect(Math.max(...(inverted.sculpt?.mask ?? []))).toBe(0.5);
  });

  test('lasso mask + hide use projected polygon test', () => {
    const square: Array<[number, number, number]> = [
      [-0.6, 0.6, 0],
      [0.1, 0.6, 0],
      [0.1, -0.6, 0],
      [-0.6, -0.6, 0],
    ];
    expect(pointInLasso([-0.5, 0.5, 0], square, [0, 0, 1])).toBe(true);
    expect(pointInLasso([0.5, 0.5, 0], square, [0, 0, 1])).toBe(false);
    const cube = primitiveMesh('cube');
    const masked = applySculptMaskBy(cube, 'lasso', { polygon: square, normal: [0, 0, 1] });
    expect((masked.sculpt?.mask ?? []).filter((m) => m === 1).length).toBeGreaterThan(0);
    expect((masked.sculpt?.mask ?? []).filter((m) => m === 1).length).toBeLessThan(8);
    const hidden = applySculptHide(cube, 'hideLasso', { polygon: square, normal: [0, 0, 1] });
    expect(sculptStatistics(hidden).hiddenFaces).toBeGreaterThan(0);
    expect(sculptStatistics(hidden).hiddenFaces).toBeLessThan(6);
  });

  test('face sets by sharp edges split cube, boundary smooth relaxes boundary only', () => {
    const cube = primitiveMesh('cube');
    const sets = applySculptFaceSetOperator(cube, 'bySharpEdges', { angleDegrees: 30 });
    expect(sculptStatistics(sets).faceSetCount).toBe(6);
    const merged = applySculptFaceSetOperator(cube, 'bySharpEdges', { angleDegrees: 120 });
    expect(sculptStatistics(merged).faceSetCount).toBe(1);
    const drawn = applySculptStroke(cube, brush({ type: 'draw', radius: 0.6 }), [dab(0)]);
    const split = applySculptFaceSetOperator(drawn, 'byNormals');
    const smoothed = applySculptFaceSetOperator(split, 'boundarySmooth', { iterations: 3 });
    expect(smoothed.vertices).not.toEqual(split.vertices);
    expect(smoothed.sculpt?.faceSets).toEqual(split.sculpt?.faceSets);
  });

  test('hide other face sets keeps only the active set visible', () => {
    const sets = applySculptFaceSetOperator(primitiveMesh('cube'), 'byNormals');
    const hidden = applySculptHide(sets, 'hideOtherFaceSets', { faceSetId: 1 });
    expect(sculptStatistics(hidden).hiddenFaces).toBe(5);
    expect(sculptStatistics(applySculptHide(hidden, 'showAll')).hiddenFaces).toBe(0);
  });
});
