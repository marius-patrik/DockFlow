import {
  describe,
  expect,
  test,
} from 'bun:test';
import {
  createDocument,
  nodeBounds,
  type VectorNode,
} from '../../../plugins/vector/functions/illustrator/model';
import {
  formatTransformDialogFields,
  previewTransformDialog,
  resolveTransformDialogFields,
} from '../../../plugins/vector/functions/illustrator/transform-dialog-fields';
const rect = (id: string, x: number, y: number, locked = false): VectorNode =>
  ({
    kind: 'shape',
    id,
    name: id,
    shape: 'rect',
    x,
    y,
    width: 100,
    height: 50,
    appearance: { opacity: 1, items: [] },
    visible: true,
    locked,
  }) as VectorNode;

const docWith = (...nodes: VectorNode[]) => ({ ...createDocument('t'), nodes });

describe('transform dialog fields (PLAN row 40)', () => {
  test('move horizontal/vertical accept unit expressions and derive polar pair', () => {
    const result = resolveTransformDialogFields('move', { horizontal: '10mm+5pt', vertical: '-2' });
    expect(result.ok).toBe(true);
    if (!result.ok || result.spec.kind !== 'move') throw new Error('expected move');
    expect(result.spec.dx).toBeCloseTo((10 * 72) / 25.4 + 5);
    expect(result.spec.dy).toBe(-2);
    expect(Number(result.derived.distance)).toBeCloseTo(Math.hypot(result.spec.dx, -2), 2);
  });

  test('move distance+angle wins and syncs horizontal/vertical; angle alone keeps length', () => {
    const polar = resolveTransformDialogFields('move', {
      horizontal: '999',
      distance: '100',
      angle: '90deg',
    });
    expect(polar.ok).toBe(true);
    if (!polar.ok || polar.spec.kind !== 'move') throw new Error('expected move');
    expect(polar.spec.dx).toBeCloseTo(0);
    expect(polar.spec.dy).toBeCloseTo(100);
    expect(polar.derived).toEqual({ horizontal: '0', vertical: '100' });

    const rotated = resolveTransformDialogFields('move', {
      horizontal: '30',
      vertical: '40',
      angle: '0',
    });
    expect(rotated.ok).toBe(true);
    if (!rotated.ok || rotated.spec.kind !== 'move') throw new Error('expected move');
    expect(rotated.spec.dx).toBeCloseTo(50);
    expect(rotated.spec.dy).toBeCloseTo(0);
  });

  test('scale percent, uniform toggle, flip sign; zero and identity refuse by name', () => {
    const scaled = resolveTransformDialogFields('scale', { scaleX: '50%', scaleY: '25*2' });
    expect(scaled.ok).toBe(true);
    if (!scaled.ok || scaled.spec.kind !== 'scale') throw new Error('expected scale');
    expect(scaled.spec).toEqual({ kind: 'scale', scaleX: 50, scaleY: 50 });

    const uniform = resolveTransformDialogFields('scale', { uniform: true, uniformScale: '-200' });
    expect(uniform.ok).toBe(true);
    if (!uniform.ok || uniform.spec.kind !== 'scale') throw new Error('expected scale');
    expect(uniform.spec).toEqual({ kind: 'scale', scaleX: -200, scaleY: -200 });

    const zero = resolveTransformDialogFields('scale', { scaleX: '0', scaleY: 'abc' });
    expect(zero.ok).toBe(false);
    // Every bad field is named at once, not just the first.
    expect(zero.errors).toEqual([{ field: 'scaleY', refusal: 'invalid-expression' }]);
    const identity = resolveTransformDialogFields('scale', { scaleX: '100', scaleY: '100%' });
    expect(identity.errors).toEqual([{ field: 'scaleX', refusal: 'identity-scale' }]);
    const zeroOnly = resolveTransformDialogFields('scale', { scaleX: '0' });
    expect(zeroOnly.errors).toEqual([{ field: 'scaleX', refusal: 'zero-scale' }]);
  });

  test('rotate normalizes, reflect/shear validate axis and angle range', () => {
    const rotate = resolveTransformDialogFields('rotate', { angle: '450' });
    expect(rotate.ok && rotate.spec).toEqual({ kind: 'rotate', angle: 90 });
    expect(resolveTransformDialogFields('rotate', { angle: '360' }).errors).toEqual([
      { field: 'angle', refusal: 'zero-rotation' },
    ]);
    expect(resolveTransformDialogFields('rotate', {}).errors).toEqual([
      { field: 'angle', refusal: 'field-required' },
    ]);

    const reflect = resolveTransformDialogFields('reflect', { axis: 'angle', angle: '30' });
    expect(reflect.ok && reflect.spec).toEqual({ kind: 'reflect', axis: 'angle', angle: 30 });
    expect(resolveTransformDialogFields('reflect', { axis: 'diagonal' }).errors).toEqual([
      { field: 'axis', refusal: 'unknown-axis' },
    ]);

    expect(resolveTransformDialogFields('shear', { angle: '90', axis: 'vertical' }).errors).toEqual(
      [{ field: 'angle', refusal: 'shear-angle-out-of-range' }],
    );
    const shear = resolveTransformDialogFields('shear', { angle: '-15' });
    expect(shear.ok && shear.spec).toEqual({ kind: 'shear', angle: -15, axis: 'horizontal' });
  });

  test('options pass through; invalid pivot refuses before field parsing', () => {
    const result = resolveTransformDialogFields(
      'rotate',
      { angle: '45', copy: true, scaleStrokes: true, transformFills: false },
      { pivot: { x: 1, y: 2 } },
    );
    expect(result.ok).toBe(true);
    expect(result.options).toMatchObject({
      copy: true,
      scaleStrokes: true,
      transformFills: false,
      pivot: { x: 1, y: 2 },
    });
    const bad = resolveTransformDialogFields(
      'rotate',
      { angle: '45' },
      { pivot: { x: Number.NaN, y: 0 } },
    );
    expect(bad.errors).toEqual([{ field: 'pivot', refusal: 'invalid-pivot' }]);
  });

  test('format round-trips through resolve for every kind', () => {
    const specs = [
      { kind: 'move', dx: 30, dy: -40 },
      { kind: 'rotate', angle: -90 },
      { kind: 'reflect', axis: 'angle', angle: 30 },
      { kind: 'reflect', axis: 'vertical' },
      { kind: 'scale', scaleX: 50, scaleY: 200 },
      { kind: 'shear', angle: 15, axis: 'vertical' },
    ] as const;
    for (const spec of specs) {
      const fields = formatTransformDialogFields(spec);
      // Move fields carry both pairs; polar pair must reproduce dx/dy.
      const resolved = resolveTransformDialogFields(spec.kind, fields);
      expect(resolved.ok).toBe(true);
      if (!resolved.ok) throw new Error('expected ok');
      expect(resolved.spec.kind).toBe(spec.kind);
      for (const [key, value] of Object.entries(spec)) {
        const got = (resolved.spec as Record<string, unknown>)[key];
        if (typeof value === 'number') expect(got as number).toBeCloseTo(value, 2);
        else expect(got).toBe(value);
      }
    }
  });

  test('preview reports bounds without mutating the document or copying', () => {
    const doc = docWith(rect('a', 0, 0), rect('b', 200, 0));
    const preview = previewTransformDialog(doc, ['a'], 'move', {
      horizontal: '10',
      vertical: '20',
      copy: true,
    });
    expect(preview.ok).toBe(true);
    expect(preview.bounds).toHaveLength(1);
    for (const box of [preview.bounds[0], preview.union]) {
      expect(box?.x).toBeCloseTo(10);
      expect(box?.y).toBeCloseTo(20);
      expect(box?.width).toBeCloseTo(100);
      expect(box?.height).toBeCloseTo(50);
    }
    expect(doc.nodes).toHaveLength(2);
    expect(nodeBounds(doc.nodes[0] as VectorNode).x).toBe(0);
  });

  test('preview refuses empty, missing, locked selections and bad fields by name', () => {
    const doc = docWith(rect('a', 0, 0, true));
    expect(previewTransformDialog(doc, [], 'rotate', { angle: '45' }).refusal).toBe('no-selection');
    expect(previewTransformDialog(doc, ['nope'], 'rotate', { angle: '45' }).refusal).toBe(
      'selection-not-found',
    );
    expect(previewTransformDialog(doc, ['a'], 'rotate', { angle: '45' }).refusal).toBe(
      'selection-locked',
    );
    const open = docWith(rect('a', 0, 0));
    const bad = previewTransformDialog(open, ['a'], 'scale', { scaleX: 'junk' });
    expect(bad.refusal).toBe('invalid-fields');
    expect(bad.errors).toEqual([{ field: 'scaleX', refusal: 'invalid-expression' }]);
    expect(bad.bounds).toEqual([]);
  });
});
