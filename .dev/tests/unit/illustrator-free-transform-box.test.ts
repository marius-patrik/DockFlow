import {
  describe,
  expect,
  test,
} from 'bun:test';
import {
  applyFreeTransformBoxDrag,
  classifyFreeTransformPoint,
  resolveFreeTransformBoxDrag,
} from '../../../plugins/vector/functions/illustrator/free-transform-box';
import {
  createDocument,
  nodeBounds,
  type VectorNode,
} from '../../../plugins/vector/functions/illustrator/model';
const bounds = { x: 100, y: 100, width: 200, height: 100 };

const rect = (id: string): VectorNode =>
  ({
    kind: 'shape',
    id,
    name: id,
    shape: 'rect',
    x: 100,
    y: 100,
    width: 200,
    height: 100,
    appearance: { opacity: 1, items: [] },
    visible: true,
    locked: false,
  }) as VectorNode;

describe('free transform box zones', () => {
  test('classifies handles, interior, rotate ring and outside', () => {
    expect(classifyFreeTransformPoint(bounds, { x: 300, y: 200 }).zone).toEqual({
      kind: 'scale-corner',
      corner: 2,
    });
    expect(classifyFreeTransformPoint(bounds, { x: 300, y: 150 }).zone).toEqual({
      kind: 'scale-edge',
      edge: 1,
    });
    expect(classifyFreeTransformPoint(bounds, { x: 200, y: 150 }).zone).toEqual({
      kind: 'move',
    });
    expect(classifyFreeTransformPoint(bounds, { x: 88, y: 88 }).zone).toEqual({
      kind: 'rotate',
      corner: 0,
    });
    expect(classifyFreeTransformPoint(bounds, { x: 312, y: 212 }).zone).toEqual({
      kind: 'rotate',
      corner: 2,
    });
    // Beside the box but not beyond a corner on both axes: no zone.
    expect(classifyFreeTransformPoint(bounds, { x: 88, y: 150 }).zone).toEqual({
      kind: 'outside',
    });
    expect(classifyFreeTransformPoint(bounds, { x: 500, y: 500 }).zone).toEqual({
      kind: 'outside',
    });
    expect(classifyFreeTransformPoint(bounds, { x: Number.NaN, y: 0 }).zone).toEqual({
      kind: 'outside',
    });
  });

  test('handles win over the interior and cursors follow the zone', () => {
    const hit = classifyFreeTransformPoint(bounds, { x: 102, y: 102 });
    expect(hit.zone.kind).toBe('scale-corner');
    expect(hit.cursor).toBe('nwse-resize');
    expect(classifyFreeTransformPoint(bounds, { x: 200, y: 150 }).cursor).toBe('move');
    expect(classifyFreeTransformPoint(bounds, { x: 200, y: 100 }).cursor).toBe('ns-resize');
  });
});

describe('free transform box drags', () => {
  test('inside drag moves; Shift constrains to the dominant axis; Alt copies', () => {
    const drag = {
      bounds,
      zone: { kind: 'move' } as const,
      start: { x: 200, y: 150 },
      current: { x: 230, y: 140 },
    };
    expect(resolveFreeTransformBoxDrag(drag)).toMatchObject({
      ok: true,
      spec: { kind: 'move', dx: 30, dy: -10 },
      copy: false,
    });
    expect(resolveFreeTransformBoxDrag({ ...drag, modifiers: { shift: true } })).toMatchObject({
      ok: true,
      spec: { kind: 'move', dx: 30, dy: 0 },
    });
    expect(resolveFreeTransformBoxDrag({ ...drag, modifiers: { alt: true } })).toMatchObject({
      ok: true,
      copy: true,
    });
    expect(resolveFreeTransformBoxDrag({ ...drag, current: drag.start })).toEqual({
      ok: false,
      refusal: 'zero-move',
    });
  });

  test('outside-corner drag rotates about the centre; Shift snaps to 15 degrees', () => {
    // Start due right of centre (200,150), drag to due below: +90°.
    const drag = {
      bounds,
      zone: { kind: 'rotate', corner: 1 } as const,
      start: { x: 320, y: 150 },
      current: { x: 200, y: 270 },
    };
    expect(resolveFreeTransformBoxDrag(drag)).toMatchObject({
      ok: true,
      spec: { kind: 'rotate', angle: 90 },
      pivot: { x: 200, y: 150 },
    });
    const snapped = resolveFreeTransformBoxDrag({
      ...drag,
      current: { x: 200 + 120 * Math.cos(0.35), y: 150 + 120 * Math.sin(0.35) },
      modifiers: { shift: true },
    });
    expect(snapped).toMatchObject({ ok: true, spec: { kind: 'rotate', angle: 15 } });
    expect(resolveFreeTransformBoxDrag({ ...drag, start: { x: 200, y: 150 } })).toEqual({
      ok: false,
      refusal: 'drag-starts-on-centre',
    });
  });

  test('corner drag scales about the opposite corner; Shift is uniform; Alt from centre', () => {
    const drag = {
      bounds,
      zone: { kind: 'scale-corner', corner: 2 } as const,
      start: { x: 300, y: 200 },
      current: { x: 500, y: 250 },
    };
    expect(resolveFreeTransformBoxDrag(drag)).toMatchObject({
      ok: true,
      spec: { kind: 'scale', scaleX: 200, scaleY: 150 },
      pivot: { x: 100, y: 100 },
    });
    expect(resolveFreeTransformBoxDrag({ ...drag, modifiers: { shift: true } })).toMatchObject({
      ok: true,
      spec: { kind: 'scale', scaleX: 200, scaleY: 200 },
    });
    expect(resolveFreeTransformBoxDrag({ ...drag, modifiers: { alt: true } })).toMatchObject({
      ok: true,
      spec: { kind: 'scale', scaleX: 300, scaleY: 200 },
      pivot: { x: 200, y: 150 },
      copy: true,
    });
    // Dragging the corner onto the pivot line is a named refusal.
    expect(resolveFreeTransformBoxDrag({ ...drag, current: { x: 100, y: 250 } })).toEqual({
      ok: false,
      refusal: 'zero-scale',
    });
  });

  test('side drag scales one axis, flips past the opposite side, Shift is uniform', () => {
    const drag = {
      bounds,
      zone: { kind: 'scale-edge', edge: 1 } as const,
      start: { x: 300, y: 150 },
      current: { x: 400, y: 150 },
    };
    expect(resolveFreeTransformBoxDrag(drag)).toMatchObject({
      ok: true,
      spec: { kind: 'scale', scaleX: 150, scaleY: 100 },
      pivot: { x: 100, y: 150 },
    });
    expect(resolveFreeTransformBoxDrag({ ...drag, current: { x: 0, y: 150 } })).toMatchObject({
      ok: true,
      spec: { kind: 'scale', scaleX: -50, scaleY: 100 },
    });
    expect(resolveFreeTransformBoxDrag({ ...drag, modifiers: { shift: true } })).toMatchObject({
      ok: true,
      spec: { kind: 'scale', scaleX: 150, scaleY: 150 },
    });
    expect(resolveFreeTransformBoxDrag({ ...drag, current: drag.start })).toEqual({
      ok: false,
      refusal: 'identity-scale',
    });
  });

  test('outside and non-finite drags refuse by name', () => {
    const base = { bounds, start: { x: 0, y: 0 }, current: { x: 10, y: 10 } };
    expect(resolveFreeTransformBoxDrag({ ...base, zone: { kind: 'outside' } })).toEqual({
      ok: false,
      refusal: 'outside-bounding-box',
    });
    expect(
      resolveFreeTransformBoxDrag({
        ...base,
        zone: { kind: 'move' },
        current: { x: Number.POSITIVE_INFINITY, y: 0 },
      }),
    ).toEqual({ ok: false, refusal: 'non-finite-pointer' });
  });

  test('apply commits through the dialog path and Alt leaves the original', () => {
    const doc = { ...createDocument('t'), nodes: [rect('a')] };
    const moved = applyFreeTransformBoxDrag(doc, ['a'], {
      bounds,
      zone: { kind: 'move' },
      start: { x: 200, y: 150 },
      current: { x: 210, y: 170 },
    });
    expect(moved.resolution.ok).toBe(true);
    const movedNode = moved.document.nodes[0];
    expect(movedNode && nodeBounds(movedNode).x).toBeCloseTo(110);
    expect(movedNode && nodeBounds(movedNode).y).toBeCloseTo(120);

    const copied = applyFreeTransformBoxDrag(doc, ['a'], {
      bounds,
      zone: { kind: 'rotate', corner: 0 },
      start: { x: 320, y: 150 },
      current: { x: 200, y: 270 },
      modifiers: { alt: true },
    });
    expect(copied.document.nodes).toHaveLength(2);
    expect(copied.nodeIds).toHaveLength(1);
    expect(copied.nodeIds[0]).not.toBe('a');

    const refused = applyFreeTransformBoxDrag(doc, [], {
      bounds,
      zone: { kind: 'move' },
      start: { x: 200, y: 150 },
      current: { x: 210, y: 150 },
    });
    expect(refused.resolution).toEqual({ ok: false, refusal: 'no-selection' });
    expect(refused.document).toBe(doc);
  });
});
