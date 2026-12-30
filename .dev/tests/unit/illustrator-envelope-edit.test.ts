import {
  describe,
  expect,
  test,
} from 'bun:test';
import {
  defaultEnvelope,
  envelopeMapPoint,
  makeEnvelope,
} from '../../../plugins/vector/functions/illustrator/containers';
import {
  envelopeHandleDrag,
  envelopeHandles,
  hitTestEnvelopeHandle,
  resizeEnvelopeMesh,
  resolveEnvelopeEdit,
} from '../../../plugins/vector/functions/illustrator/envelope-edit';
import {
  createDocument,
  type EnvelopeSpec,
  type VectorNode,
} from '../../../plugins/vector/functions/illustrator/model';
const bounds = { x: 100, y: 50, width: 200, height: 100 };
const mesh = (patch: Partial<EnvelopeSpec> = {}): EnvelopeSpec => ({
  ...defaultEnvelope('mesh'),
  rows: 2,
  columns: 2,
  ...patch,
});

const rect = (id: string): VectorNode =>
  ({
    kind: 'shape',
    id,
    name: id,
    shape: 'rect',
    x: 100,
    y: 50,
    width: 200,
    height: 100,
    appearance: { opacity: 1, items: [] },
    visible: true,
    locked: false,
  }) as VectorNode;

describe('envelope on-canvas editing (PLAN row 40)', () => {
  test('mesh handles cover the grid and drag round-trips through envelopeMapPoint', () => {
    const spec = mesh();
    const handles = envelopeHandles(spec, bounds);
    expect(handles).toHaveLength(9);
    expect(handles[4]?.point).toEqual({ x: 200, y: 100 });

    const dragged = envelopeHandleDrag(spec, bounds, 'mesh-1-1', { x: 240, y: 130 });
    expect(dragged.refusal).toBeNull();
    expect(dragged.handles[4]?.point).toEqual({ x: 240, y: 130 });
    // Centre of the contents now maps to the dragged control point.
    expect(envelopeMapPoint(dragged.envelope, bounds, { x: 200, y: 100 })).toEqual({
      x: 240,
      y: 130,
    });
    // Input spec untouched.
    expect(spec.meshPoints).toEqual([]);
  });

  test('warp handles invert: dragging bend/horizontal/vertical sets clamped percents', () => {
    const spec = { ...defaultEnvelope('warp'), bend: 50, horizontal: 0, vertical: 0 };
    const handles = envelopeHandles(spec, bounds);
    expect(handles.map((h) => h.id)).toEqual(['warp-bend', 'warp-horizontal', 'warp-vertical']);
    expect(handles[0]?.point).toEqual({ x: 200, y: 75 });

    const bent = envelopeHandleDrag(spec, bounds, 'warp-bend', { x: 200, y: -500 });
    expect(bent.envelope.bend).toBe(100);
    const skewed = envelopeHandleDrag(spec, bounds, 'warp-horizontal', { x: 250, y: 150 });
    expect(skewed.envelope.horizontal).toBe(50);
    const dropped = envelopeHandleDrag(spec, bounds, 'warp-vertical', { x: 300, y: 125 });
    expect(dropped.envelope.vertical).toBe(50);
    expect(envelopeHandleDrag(spec, bounds, 'nope', { x: 0, y: 0 }).refusal).toContain(
      'unknown warp envelope handle',
    );
  });

  test('top-object anchor drag shifts its bezier handles by the same delta', () => {
    const spec: EnvelopeSpec = {
      ...defaultEnvelope('top-object'),
      topSubpaths: [
        {
          closed: true,
          anchors: [
            { point: { x: 100, y: 50 }, outHandle: { x: 150, y: 50 } },
            { point: { x: 300, y: 50 }, inHandle: { x: 250, y: 50 } },
          ],
        },
      ],
    };
    expect(envelopeHandles(spec, bounds)).toHaveLength(2);
    const dragged = envelopeHandleDrag(spec, bounds, 'top-0-0', { x: 80, y: 20 });
    expect(dragged.refusal).toBeNull();
    expect(dragged.envelope.topSubpaths?.[0]?.anchors[0]).toEqual({
      point: { x: 80, y: 20 },
      outHandle: { x: 130, y: 20 },
    });
    expect(envelopeHandleDrag(spec, bounds, 'top-0-9', { x: 0, y: 0 }).refusal).toContain(
      'out of range',
    );
  });

  test('hit test picks the nearest handle within radius only', () => {
    const handles = envelopeHandles(mesh(), bounds);
    expect(hitTestEnvelopeHandle(handles, { x: 203, y: 98 }, 6)?.id).toBe('mesh-1-1');
    expect(hitTestEnvelopeHandle(handles, { x: 150, y: 75 }, 6)).toBeNull();
    expect(hitTestEnvelopeHandle(handles, { x: 200, y: 100 }, -1)).toBeNull();
  });

  test('mesh resize preserves the deformed shape at sampled points', () => {
    const spec = mesh({
      rows: 1,
      columns: 1,
      meshPoints: [
        { x: 0, y: 0 },
        { x: 0.2, y: 0 },
        { x: 0, y: 0.1 },
        { x: 0.2, y: 0.1 },
      ],
    });
    const resized = resizeEnvelopeMesh(spec, 4, 3);
    expect(resized.refusal).toBeNull();
    expect(resized.envelope.meshPoints).toHaveLength(20);
    for (const point of [
      { x: 100, y: 50 },
      { x: 200, y: 100 },
      { x: 300, y: 150 },
      { x: 150, y: 125 },
    ]) {
      const before = envelopeMapPoint(spec, bounds, point);
      const after = envelopeMapPoint(resized.envelope, bounds, point);
      expect(after.x).toBeCloseTo(before.x, 6);
      expect(after.y).toBeCloseTo(before.y, 6);
    }
    expect(resizeEnvelopeMesh(defaultEnvelope('warp'), 2, 2).refusal).toContain('mesh envelope');
    expect(resizeEnvelopeMesh(spec, 0, 2).refusal).toContain('1 to 50');
  });

  test('edit contents vs edit envelope resolves children or handles, refusing by name', () => {
    const doc = makeEnvelope({ ...createDocument('t'), nodes: [rect('a')] }, ['a'], mesh());
    const group = doc.nodes[0] as VectorNode;
    const contents = resolveEnvelopeEdit(doc, group.id, 'contents', bounds);
    expect(contents.refusal).toBeNull();
    expect(contents.contentNodeIds).toEqual(['a']);
    expect(contents.handles).toEqual([]);

    const envelope = resolveEnvelopeEdit(doc, group.id, 'envelope', bounds);
    expect(envelope.refusal).toBeNull();
    expect(envelope.handles).toHaveLength(9);
    expect(envelope.contentNodeIds).toEqual([]);

    expect(resolveEnvelopeEdit(doc, 'missing', 'contents', bounds).refusal).toContain(
      'no such node',
    );
    const plain = { ...createDocument('t'), nodes: [rect('a')] };
    expect(resolveEnvelopeEdit(plain, 'a', 'envelope', bounds).refusal).toContain(
      'not an envelope',
    );
  });
});
