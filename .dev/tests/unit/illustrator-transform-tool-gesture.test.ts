import { describe, expect, test } from 'bun:test';
import { applyDialogTransform } from '@dockflow/plugin-vector/functions/illustrator/apply-dialog-transform';
import {
  createDocument,
  nodeBounds,
  type VectorNode,
} from '../../../plugins/vector/functions/illustrator/model';
import {
  altClickTransformDialog,
  reflectAxisDrag,
  resolveToolPivot,
  rotateDrag,
  scaleDrag,
  shearDrag,
} from '../../../plugins/vector/functions/illustrator/transform-tool-gesture';

const bounds = { x: 100, y: 100, width: 200, height: 100 };

const rect = (id: string, x: number, y: number): VectorNode =>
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
    locked: false,
  }) as VectorNode;

describe('resolveToolPivot', () => {
  test('snaps to the nearest reference point within threshold', () => {
    expect(resolveToolPivot({ x: 203, y: 148 }, bounds)).toEqual({
      ok: true,
      value: { pivot: { x: 200, y: 150 }, snappedTo: 4 },
    });
    expect(resolveToolPivot({ x: 106, y: 100 }, bounds)).toEqual({
      ok: true,
      value: { pivot: { x: 100, y: 100 }, snappedTo: 0 },
    });
  });

  test('keeps a free pivot outside threshold or without bounds', () => {
    expect(resolveToolPivot({ x: 160, y: 130 }, bounds)).toEqual({
      ok: true,
      value: { pivot: { x: 160, y: 130 }, snappedTo: null },
    });
    expect(resolveToolPivot({ x: 5, y: 7 })).toEqual({
      ok: true,
      value: { pivot: { x: 5, y: 7 }, snappedTo: null },
    });
    // Threshold 0 snaps only an exact reference point.
    expect(resolveToolPivot({ x: 200, y: 150 }, bounds, 0)).toEqual({
      ok: true,
      value: { pivot: { x: 200, y: 150 }, snappedTo: 4 },
    });
  });

  test('refuses non-finite input by name', () => {
    expect(resolveToolPivot({ x: Number.NaN, y: 0 }, bounds)).toEqual({
      ok: false,
      reason: 'pivot click must be finite',
    });
    expect(resolveToolPivot({ x: 0, y: 0 }, bounds, -1)).toEqual({
      ok: false,
      reason: 'snap threshold must be a finite non-negative number',
    });
    expect(resolveToolPivot({ x: 0, y: 0 }, { x: 0, y: 0, width: -5, height: 10 })).toEqual({
      ok: false,
      reason: 'selection bounds must be finite with non-negative size',
    });
  });
});

describe('altClickTransformDialog', () => {
  test('each tool opens with its dialog defaults at the snapped pivot', () => {
    const click = { x: 301, y: 199 };
    expect(altClickTransformDialog('rotate', click, bounds)).toEqual({
      ok: true,
      value: {
        tool: 'rotate',
        pivot: { x: 300, y: 200 },
        snappedTo: 8,
        copy: false,
        spec: { kind: 'rotate', angle: 0 },
      },
    });
    const reflect = altClickTransformDialog('reflect', click, bounds, { copy: true });
    expect(reflect.ok && reflect.value.spec).toEqual({ kind: 'reflect', axis: 'vertical' });
    expect(reflect.ok && reflect.value.copy).toBe(true);
    const scale = altClickTransformDialog('scale', click, bounds);
    expect(scale.ok && scale.value.spec).toEqual({ kind: 'scale', scaleX: 100, scaleY: 100 });
    const shear = altClickTransformDialog('shear', click, bounds);
    expect(shear.ok && shear.value.spec).toEqual({
      kind: 'shear',
      angle: 0,
      axis: 'horizontal',
    });
  });

  test('defaults are copies, not shared mutable state', () => {
    const first = altClickTransformDialog('rotate', { x: 0, y: 0 });
    if (first.ok && first.value.spec.kind === 'rotate') first.value.spec.angle = 45;
    const second = altClickTransformDialog('rotate', { x: 0, y: 0 });
    expect(second.ok && second.value.spec).toEqual({ kind: 'rotate', angle: 0 });
  });
});

describe('rotateDrag', () => {
  test('signed swept angle, Shift constrains to 15 degrees', () => {
    const pivot = { x: 0, y: 0 };
    const quarter = rotateDrag(pivot, { x: 10, y: 0 }, { x: 0, y: 10 });
    expect(quarter.ok && quarter.value.angle).toBeCloseTo(90);
    const back = rotateDrag(pivot, { x: 0, y: 10 }, { x: 10, y: 0 });
    expect(back.ok && back.value.angle).toBeCloseTo(-90);
    // 20° of sweep constrains to 15°.
    const end = { x: Math.cos(Math.PI / 9) * 10, y: Math.sin(Math.PI / 9) * 10 };
    const constrained = rotateDrag(pivot, { x: 10, y: 0 }, end, { constrain: true });
    expect(constrained.ok && constrained.value.angle).toBe(15);
    // Sweeping past 180 wraps to the signed equivalent.
    const wrapped = rotateDrag(pivot, { x: 10, y: 0 }, { x: -10, y: -0.001 });
    expect(wrapped.ok && wrapped.value.angle).toBeLessThan(-179);
  });

  test('refuses drags touching the pivot', () => {
    expect(rotateDrag({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 5, y: 5 })).toEqual({
      ok: false,
      reason: 'rotate drag cannot start on the pivot',
    });
    expect(rotateDrag({ x: 0, y: 0 }, { x: 5, y: 5 }, { x: 0, y: 0 })).toEqual({
      ok: false,
      reason: 'rotate drag cannot end on the pivot',
    });
  });
});

describe('reflectAxisDrag', () => {
  test('classifies horizontal, vertical and angled axes', () => {
    expect(reflectAxisDrag({ x: 10, y: 10 }, { x: 60, y: 10 })).toEqual({
      ok: true,
      value: {
        pivot: { x: 10, y: 10 },
        axis: 'horizontal',
        angle: 0,
        spec: { kind: 'reflect', axis: 'horizontal' },
      },
    });
    const vertical = reflectAxisDrag({ x: 10, y: 60 }, { x: 10, y: 10 });
    expect(vertical.ok && vertical.value.axis).toBe('vertical');
    expect(vertical.ok && vertical.value.angle).toBe(90);
    const diagonal = reflectAxisDrag({ x: 0, y: 0 }, { x: 10, y: 10 });
    expect(diagonal.ok && diagonal.value.axis).toBe('angle');
    expect(diagonal.ok && diagonal.value.angle).toBeCloseTo(45);
    // Dragging the axis backwards normalises to the same line angle.
    const backwards = reflectAxisDrag({ x: 10, y: 10 }, { x: 0, y: 0 });
    expect(backwards.ok && backwards.value.angle).toBeCloseTo(45);
  });

  test('Shift constrains the axis to 45 degree steps', () => {
    const end = { x: Math.cos(Math.PI / 9) * 10, y: Math.sin(Math.PI / 9) * 10 };
    const constrained = reflectAxisDrag({ x: 0, y: 0 }, end, { constrain: true });
    expect(constrained.ok && constrained.value.axis).toBe('horizontal');
    expect(reflectAxisDrag({ x: 1, y: 1 }, { x: 1, y: 1 })).toEqual({
      ok: false,
      reason: 'reflect axis drag needs a non-zero length',
    });
  });
});

describe('scaleDrag', () => {
  test('per-axis percents, signed across the pivot', () => {
    const pivot = { x: 100, y: 100 };
    const grown = scaleDrag(pivot, { x: 150, y: 125 }, { x: 200, y: 100 });
    expect(grown.ok && grown.value.scaleX).toBeCloseTo(200);
    expect(grown.ok && grown.value.scaleY).toBeCloseTo(0);
    const flipped = scaleDrag(pivot, { x: 150, y: 150 }, { x: 50, y: 150 });
    expect(flipped.ok && flipped.value.scaleX).toBeCloseTo(-100);
    expect(flipped.ok && flipped.value.scaleY).toBeCloseTo(100);
  });

  test('axis-aligned start and uniform mode', () => {
    const pivot = { x: 0, y: 0 };
    // Start on the vertical axis through the pivot: x takes y's factor.
    const aligned = scaleDrag(pivot, { x: 0, y: 50 }, { x: 10, y: 100 });
    expect(aligned.ok && aligned.value.scaleX).toBeCloseTo(200);
    expect(aligned.ok && aligned.value.scaleY).toBeCloseTo(200);
    const uniform = scaleDrag(pivot, { x: 30, y: 40 }, { x: 60, y: 80 }, { uniform: true });
    expect(uniform.ok && uniform.value.scaleX).toBeCloseTo(200);
    const uniformFlip = scaleDrag(pivot, { x: 30, y: 40 }, { x: -30, y: -40 }, { uniform: true });
    expect(uniformFlip.ok && uniformFlip.value.scaleX).toBeCloseTo(-100);
  });

  test('refuses zero-scale drags', () => {
    expect(scaleDrag({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 5, y: 5 })).toEqual({
      ok: false,
      reason: 'scale drag cannot start on the pivot',
    });
    expect(scaleDrag({ x: 0, y: 0 }, { x: 5, y: 5 }, { x: 0, y: 0 })).toEqual({
      ok: false,
      reason: 'scale drag cannot end on the pivot (zero scale)',
    });
  });
});

describe('shearDrag', () => {
  test('angle from travel over pivot distance, both axes', () => {
    const pivot = { x: 0, y: 0 };
    const horizontal = shearDrag(pivot, { x: 0, y: 100 }, { x: 100, y: 100 });
    expect(horizontal.ok && horizontal.value.angle).toBeCloseTo(45);
    const vertical = shearDrag(pivot, { x: 100, y: 0 }, { x: 100, y: -100 }, { axis: 'vertical' });
    expect(vertical.ok && vertical.value.angle).toBeCloseTo(-45);
    const constrained = shearDrag(pivot, { x: 0, y: 100 }, { x: 40, y: 100 }, { constrain: true });
    expect(constrained.ok && constrained.value.angle).toBe(15);
  });

  test('refuses on-axis starts and degenerate angles', () => {
    expect(shearDrag({ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 60, y: 0 })).toEqual({
      ok: false,
      reason: "shear drag cannot start on the pivot's horizontal axis",
    });
    const steep = shearDrag({ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1000, y: 1 });
    expect(steep).toEqual({ ok: false, reason: 'shear angle must stay below 89 degrees' });
  });
});

describe('gesture specs feed applyDialogTransform', () => {
  test('reflect axis drag flips artwork across the dragged axis', () => {
    const doc = { ...createDocument('t'), nodes: [rect('a', 0, 0)] };
    const gesture = reflectAxisDrag({ x: 150, y: 0 }, { x: 150, y: 100 });
    if (!gesture.ok) throw new Error(gesture.reason);
    const { document } = applyDialogTransform(doc, ['a'], gesture.value.spec, {
      pivot: gesture.value.pivot,
    });
    const b = nodeBounds(document.nodes[0] as VectorNode);
    expect(b.x).toBeCloseTo(200);
    expect(b.width).toBeCloseTo(100);
  });

  test('rotate drag about an Alt-click pivot copies the artwork', () => {
    const doc = { ...createDocument('t'), nodes: [rect('a', 0, 0)] };
    const dialog = altClickTransformDialog('rotate', { x: 0, y: 0 }, nodeBounds(rect('a', 0, 0)));
    if (!dialog.ok) throw new Error(dialog.reason);
    expect(dialog.value.snappedTo).toBe(0);
    const drag = rotateDrag(dialog.value.pivot, { x: 100, y: 0 }, { x: 0, y: 100 });
    if (!drag.ok) throw new Error(drag.reason);
    const { document, nodeIds } = applyDialogTransform(doc, ['a'], drag.value.spec, {
      pivot: dialog.value.pivot,
      copy: true,
    });
    expect(document.nodes).toHaveLength(2);
    const copy = document.nodes.find((n) => n.id === nodeIds[0]) as VectorNode;
    expect(nodeBounds(copy).x).toBeCloseTo(-50);
    expect(nodeBounds(copy).width).toBeCloseTo(50);
  });
});
