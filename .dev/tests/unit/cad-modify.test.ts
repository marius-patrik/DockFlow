import { describe, expect, test } from 'bun:test';
import { modifyCatalogue } from '../../../packages/client/src/lib/cad/modify-catalogue';
import { resolveAlign } from '../../../packages/client/src/lib/cad/resolve-align';
import { resolveCombine } from '../../../packages/client/src/lib/cad/resolve-combine';
import { resolveDraft } from '../../../packages/client/src/lib/cad/resolve-draft';
import { resolveMove } from '../../../packages/client/src/lib/cad/resolve-move';
import { toolVolume } from '../../../packages/client/src/lib/cad/tool-volume';

describe('cad draft/combine/move/align (slice 31)', () => {
  test('catalogue lists axes, operations, shapes, faces', () => {
    const catalogue = modifyCatalogue();
    expect(catalogue.pullAxes).toEqual(['x', 'y', 'z']);
    expect(catalogue.combineOperations).toEqual(['join', 'cut', 'intersect']);
    expect(catalogue.toolShapes).toContain('torus');
    expect(catalogue.alignFaces).toEqual(['min', 'max', 'centre']);
  });

  test('draft pull direction, flip, parting defaults and warnings', () => {
    const bbox = {
      min: [0, 0, 0] as [number, number, number],
      max: [50, 30, 10] as [number, number, number],
    };
    const plain = resolveDraft({ angle: 5 }, bbox);
    expect(plain.pullDirection).toEqual([0, 0, 1]);
    expect(plain.partingOffset).toBe(0);
    expect(plain.warnings).toEqual([]);
    const flipped = resolveDraft({ angle: 5, pullAxis: 'x', flip: true, partingOffset: 25 }, bbox);
    expect(flipped.pullDirection).toEqual([-1, 0, 0]);
    expect(flipped.partingOffset).toBe(25);
    const split = resolveDraft({ angle: 5, split: true, partingOffset: 5 }, bbox);
    expect(split.split).toBe(true);
    expect(split.angle2).toBe(5);
    expect(resolveDraft({ angle: 0 }).warnings.length).toBe(1);
    expect(resolveDraft({ angle: 95 }).warnings.length).toBe(1);
    expect(
      resolveDraft({ angle: 5, split: true, partingOffset: 10 }, bbox).warnings.length,
    ).toBeGreaterThan(0);
  });

  test('move point-to-point wins over translation, rotation point kept', () => {
    const move = resolveMove({
      translation: [1, 1, 1],
      fromPoint: [10, 0, 0],
      toPoint: [10, 20, 5],
      rotationAxis: 'y',
      rotationAngle: 90,
      rotationPoint: [1, 2, 3],
      copy: true,
    });
    expect(move.pointToPoint).toBe(true);
    expect(move.translation).toEqual([0, 20, 5]);
    expect(move.rotationPoint).toEqual([1, 2, 3]);
    expect(move.copy).toBe(true);
    expect(resolveMove({ translation: [3, 4, 5] }).translation).toEqual([3, 4, 5]);
  });

  test('align resolves face/centre translations from bbox', () => {
    const bbox = {
      min: [-25, -15, 0] as [number, number, number],
      max: [25, 15, 10] as [number, number, number],
    };
    expect(resolveAlign({ axis: 'z', face: 'min', target: 20 }, bbox).translation).toEqual([
      0, 0, 20,
    ]);
    expect(resolveAlign({ axis: 'x', face: 'max', target: 100 }, bbox).translation).toEqual([
      75, 0, 0,
    ]);
    expect(resolveAlign({ axis: 'y', face: 'centre', target: 10 }, bbox).translation).toEqual([
      0, 10, 0,
    ]);
    expect(resolveAlign({ axis: 'z', face: 'min', target: 0 }).warnings.length).toBe(1);
  });

  test('combine resolution and analytic tool volumes', () => {
    expect(toolVolume('box', [2, 3, 4])).toBe(24);
    expect(toolVolume('cylinder', [5, 20, 0])).toBeCloseTo(Math.PI * 25 * 20);
    expect(toolVolume('sphere', [3, 0, 0])).toBeCloseTo((4 / 3) * Math.PI * 27);
    expect(toolVolume('cone', [3, 0, 6])).toBeCloseTo(Math.PI * 18);
    expect(toolVolume('torus', [10, 2, 0])).toBeCloseTo(80 * Math.PI * Math.PI);
    const combine = resolveCombine({
      operation: 'cut',
      toolShape: 'cylinder',
      toolSize: [5, 20, 0],
      toolOrigin: [0, 0, 5],
      keepTool: true,
    });
    expect(combine.keepTool).toBe(true);
    expect(combine.toolVolume).toBeCloseTo(Math.PI * 500);
    expect(resolveCombine({ operation: 'join', keepTool: true }).warnings.length).toBeGreaterThan(
      0,
    );
  });
});
