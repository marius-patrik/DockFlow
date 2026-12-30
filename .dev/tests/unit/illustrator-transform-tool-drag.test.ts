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
  applyTransformToolDrag,
  normalizeAngle,
  resolveTransformToolClick,
  resolveTransformToolDrag,
} from '../../../plugins/vector/functions/illustrator/transform-tool-drag';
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

const docWith = (...nodes: VectorNode[]) => ({ ...createDocument('t'), nodes });

describe('transform tool drag resolution', () => {
  test('rotate drag measures angle about pivot, Shift snaps 45, Alt copies', () => {
    const drag = {
      tool: 'rotate' as const,
      pivot: { x: 0, y: 0 },
      start: { x: 100, y: 0 },
      current: { x: 0, y: 100 },
    };
    expect(resolveTransformToolDrag(drag)).toEqual({
      ok: true,
      spec: { kind: 'rotate', angle: 90 },
      copy: false,
      quad: null,
    });
    const snapped = resolveTransformToolDrag({
      ...drag,
      current: { x: 100, y: 60 },
      modifiers: { shift: true, alt: true },
    });
    expect(snapped).toEqual({
      ok: true,
      spec: { kind: 'rotate', angle: 45 },
      copy: true,
      quad: null,
    });
    expect(normalizeAngle(270)).toBe(-90);
    expect(normalizeAngle(-180)).toBe(180);
  });

  test('reflect drag defines axis angle through pivot', () => {
    expect(
      resolveTransformToolDrag({
        tool: 'reflect',
        pivot: { x: 10, y: 10 },
        start: { x: 110, y: 10 },
        current: { x: 110, y: 110 },
        modifiers: { shift: true },
      }),
    ).toEqual({
      ok: true,
      spec: { kind: 'reflect', axis: 'angle', angle: 45 },
      copy: false,
      quad: null,
    });
  });

  test('scale drag is per-axis, Shift uniform, crossing pivot flips', () => {
    const base = {
      tool: 'scale' as const,
      pivot: { x: 0, y: 0 },
      start: { x: 100, y: 50 },
      current: { x: 200, y: 50 },
    };
    expect(resolveTransformToolDrag(base)).toEqual({
      ok: true,
      spec: { kind: 'scale', scaleX: 200, scaleY: 100 },
      copy: false,
      quad: null,
    });
    const uniform = resolveTransformToolDrag({ ...base, modifiers: { shift: true } });
    if (!uniform.ok || !uniform.spec || uniform.spec.kind !== 'scale') throw new Error('scale');
    expect(uniform.spec.scaleX).toBeCloseTo(uniform.spec.scaleY);
    expect(uniform.spec.scaleX).toBeGreaterThan(100);
    expect(resolveTransformToolDrag({ ...base, current: { x: -100, y: 50 } })).toEqual({
      ok: true,
      spec: { kind: 'scale', scaleX: -100, scaleY: 100 },
      copy: false,
      quad: null,
    });
  });

  test('shear drag picks axis by dominant direction and lever distance', () => {
    const horizontal = resolveTransformToolDrag({
      tool: 'shear',
      pivot: { x: 0, y: 0 },
      start: { x: 0, y: 100 },
      current: { x: 100, y: 100 },
    });
    expect(horizontal).toEqual({
      ok: true,
      spec: { kind: 'shear', angle: 45, axis: 'horizontal' },
      copy: false,
      quad: null,
    });
    const vertical = resolveTransformToolDrag({
      tool: 'shear',
      pivot: { x: 0, y: 0 },
      start: { x: 100, y: 0 },
      current: { x: 100, y: 100 },
    });
    expect(vertical).toEqual({
      ok: true,
      spec: { kind: 'shear', angle: 45, axis: 'vertical' },
      copy: false,
      quad: null,
    });
  });

  test('free transform: plain corner scales, Ctrl perspective, Ctrl+Alt free distort', () => {
    const bounds = { x: 0, y: 0, width: 100, height: 50 };
    const base = {
      tool: 'free-transform' as const,
      pivot: { x: 50, y: 25 },
      start: { x: 100, y: 50 },
      current: { x: 200, y: 100 },
      bounds,
      corner: 2,
    };
    expect(resolveTransformToolDrag(base)).toEqual({
      ok: true,
      spec: { kind: 'scale', scaleX: 200, scaleY: 200 },
      copy: false,
      quad: null,
    });
    const perspective = resolveTransformToolDrag({
      ...base,
      current: { x: 120, y: 50 },
      modifiers: { ctrl: true },
    });
    expect(perspective).toEqual({
      ok: true,
      spec: null,
      copy: false,
      mode: 'perspective',
      quad: [
        { x: 0, y: 0 },
        { x: 80, y: 0 },
        { x: 120, y: 50 },
        { x: 0, y: 50 },
      ],
    });
    const free = resolveTransformToolDrag({
      ...base,
      current: { x: 120, y: 70 },
      modifiers: { ctrl: true, alt: true },
    });
    expect(free).toEqual({
      ok: true,
      spec: null,
      copy: false,
      mode: 'free-distort',
      quad: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 120, y: 70 },
        { x: 0, y: 50 },
      ],
    });
  });

  test('degenerate drags refuse by name', () => {
    expect(
      resolveTransformToolDrag({
        tool: 'rotate',
        pivot: { x: 0, y: 0 },
        start: { x: 0, y: 0 },
        current: { x: 10, y: 0 },
      }),
    ).toEqual({ ok: false, refusal: 'drag-starts-on-pivot' });
    expect(
      resolveTransformToolDrag({
        tool: 'scale',
        pivot: { x: 0, y: 0 },
        start: { x: 100, y: 50 },
        current: { x: 100, y: 50 },
      }),
    ).toEqual({ ok: false, refusal: 'identity-scale' });
    expect(
      resolveTransformToolDrag({
        tool: 'shear',
        pivot: { x: 0, y: 0 },
        start: { x: 50, y: 0 },
        current: { x: 150, y: 0 },
      }),
    ).toEqual({ ok: false, refusal: 'shear-lever-zero' });
  });

  test('Alt-click sets pivot and opens the tool dialog', () => {
    expect(resolveTransformToolClick('rotate', { x: 5, y: 6 }, { x: 0, y: 0 }, true)).toEqual({
      action: 'set-pivot-open-dialog',
      tool: 'rotate',
      pivot: { x: 5, y: 6 },
      dialog: 'rotate',
    });
    expect(resolveTransformToolClick('scale', { x: 5, y: 6 }, { x: 1, y: 2 }, false)).toEqual({
      action: 'begin-drag',
      tool: 'scale',
      pivot: { x: 1, y: 2 },
      dialog: null,
    });
    expect(
      resolveTransformToolClick('free-transform', { x: 5, y: 6 }, { x: 0, y: 0 }, true).dialog,
    ).toBeNull();
  });
});

describe('applyTransformToolDrag', () => {
  test('rotate drag with Alt copies and leaves original in place', () => {
    const doc = docWith(rect('a', 0, 0));
    const result = applyTransformToolDrag(doc, ['a'], {
      tool: 'rotate',
      pivot: { x: 0, y: 0 },
      start: { x: 100, y: 0 },
      current: { x: 0, y: 100 },
      modifiers: { alt: true },
    });
    expect(result.document.nodes).toHaveLength(2);
    const copy = result.document.nodes.find((n) => n.id === result.nodeIds[0]) as VectorNode;
    const b = nodeBounds(copy);
    expect(b.x).toBeCloseTo(-50);
    expect(b.y).toBeCloseTo(0);
    expect(nodeBounds(result.document.nodes[0] as VectorNode).x).toBe(0);
  });

  test('free-distort drag deforms geometry through the quad', () => {
    const doc = docWith(rect('a', 0, 0));
    const result = applyTransformToolDrag(doc, ['a'], {
      tool: 'free-transform',
      pivot: { x: 50, y: 25 },
      start: { x: 100, y: 50 },
      current: { x: 150, y: 50 },
      bounds: { x: 0, y: 0, width: 100, height: 50 },
      corner: 2,
      modifiers: { ctrl: true, alt: true },
    });
    expect(result.resolution.ok).toBe(true);
    const b = nodeBounds(result.document.nodes[0] as VectorNode);
    expect(b.width).toBeCloseTo(150);
    expect(b.height).toBeCloseTo(50);
  });

  test('refused drag returns the document unchanged with the refusal', () => {
    const doc = docWith(rect('a', 0, 0));
    const result = applyTransformToolDrag(doc, ['a'], {
      tool: 'reflect',
      pivot: { x: 0, y: 0 },
      start: { x: 100, y: 0 },
      current: { x: 0, y: 0 },
    });
    expect(result.document).toBe(doc);
    expect(result.resolution).toEqual({ ok: false, refusal: 'reflect-axis-undefined' });
  });
});
