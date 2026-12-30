import {
  describe,
  expect,
  test,
} from 'bun:test';
import {
  blendAnchorHandles,
  resolveBlendToolClick,
  setBlendCorrespondence,
} from '../../../plugins/vector/functions/illustrator/blend-tool';
import {
  blendIntermediate,
  rotateSubpathStart,
} from '../../../plugins/vector/functions/illustrator/containers';
import {
  createDocument,
  type VectorDocument,
  type VectorNode,
} from '../../../plugins/vector/functions/illustrator/model';
const square = (id: string, x: number, patch: Partial<VectorNode> = {}): VectorNode =>
  ({
    kind: 'path',
    id,
    name: id,
    subpaths: [
      {
        closed: true,
        anchors: [
          { point: { x, y: 0 } },
          { point: { x: x + 100, y: 0 } },
          { point: { x: x + 100, y: 100 } },
          { point: { x, y: 100 } },
        ],
      },
    ],
    appearance: { opacity: 1, items: [] },
    visible: true,
    locked: false,
    ...patch,
  }) as VectorNode;

const openPath = (id: string): VectorNode =>
  ({
    kind: 'path',
    id,
    name: id,
    subpaths: [
      {
        closed: false,
        anchors: [{ point: { x: 0, y: 0 } }, { point: { x: 50, y: 50 } }],
      },
    ],
    appearance: { opacity: 1, items: [] },
    visible: true,
    locked: false,
  }) as VectorNode;

const docWith = (...nodes: VectorNode[]): VectorDocument => ({
  ...createDocument('Blend tool'),
  nodes,
});

describe('blend tool click engine', () => {
  test('first click arms, second object click makes a blend without correspondence', () => {
    const doc = docWith(square('a', 0), square('b', 300));
    const armed = resolveBlendToolClick(doc, null, { nodeId: 'a' });
    expect(armed).toEqual({
      ok: true,
      state: 'awaiting-second',
      pending: { nodeId: 'a' },
    });
    if (!armed.ok || armed.state !== 'awaiting-second') throw new Error('not armed');
    const made = resolveBlendToolClick(doc, armed.pending, { nodeId: 'b' }, { steps: 3 });
    if (!made.ok || made.state !== 'made') throw new Error('not made');
    expect(made.correspondence).toBeNull();
    const blend = made.document.nodes.find((n) => n.id === made.blendId);
    expect(blend?.kind).toBe('group');
    if (blend?.kind !== 'group') throw new Error('no blend group');
    expect(blend.blend?.steps).toBe(3);
    expect(blend.blend?.anchorStart).toBeUndefined();
    expect(blend.children.map((child) => child.id)).toEqual(['a', 'b']);
  });

  test('anchor clicks set correspondence and rotate intermediate start points', () => {
    const doc = docWith(square('a', 0), square('b', 300));
    const armed = resolveBlendToolClick(doc, null, {
      nodeId: 'a',
      anchor: { subpath: 0, anchor: 0 },
    });
    if (!armed.ok || armed.state !== 'awaiting-second') throw new Error('not armed');
    const made = resolveBlendToolClick(doc, armed.pending, {
      nodeId: 'b',
      anchor: { subpath: 0, anchor: 1 },
    });
    if (!made.ok || made.state !== 'made') throw new Error('not made');
    expect(made.correspondence).toEqual({
      first: { subpath: 0, anchor: 0 },
      second: { subpath: 0, anchor: 1 },
    });
    const blend = made.document.nodes.find((n) => n.id === made.blendId);
    if (blend?.kind !== 'group' || !blend.blend) throw new Error('no blend');
    const [first, second] = blend.children;
    if (!first || !second) throw new Error('missing sources');
    const mid = blendIntermediate(made.document, first, second, 0.5, blend.blend);
    if (mid.kind !== 'path') throw new Error('intermediate is not a path');
    // Start morphs a's anchor 0 (0,0) toward b's anchor 1 (400,0).
    expect(mid.subpaths[0]?.anchors[0]?.point).toEqual({ x: 200, y: 0 });
    // Without correspondence the start morphs toward b's anchor 0 (300,0).
    const plain = blendIntermediate(made.document, first, second, 0.5);
    if (plain.kind !== 'path') throw new Error('intermediate is not a path');
    expect(plain.subpaths[0]?.anchors[0]?.point).toEqual({ x: 150, y: 0 });
  });

  test('correspondence sides follow document order, not click order', () => {
    const doc = docWith(square('a', 0), square('b', 300));
    const armed = resolveBlendToolClick(doc, null, {
      nodeId: 'b',
      anchor: { subpath: 0, anchor: 2 },
    });
    if (!armed.ok || armed.state !== 'awaiting-second') throw new Error('not armed');
    const made = resolveBlendToolClick(doc, armed.pending, { nodeId: 'a' });
    if (!made.ok || made.state !== 'made') throw new Error('not made');
    expect(made.correspondence).toEqual({
      first: { subpath: 0, anchor: 0 },
      second: { subpath: 0, anchor: 2 },
    });
  });

  test('refusals keep the pending click armed', () => {
    const doc = docWith(
      square('a', 0),
      square('locked', 300, { locked: true } as Partial<VectorNode>),
      openPath('open'),
    );
    const armed = resolveBlendToolClick(doc, null, { nodeId: 'a' });
    if (!armed.ok || armed.state !== 'awaiting-second') throw new Error('not armed');
    const same = resolveBlendToolClick(doc, armed.pending, { nodeId: 'a' });
    expect(same.ok).toBe(false);
    if (same.ok) throw new Error('same object accepted');
    expect(same.pending).toEqual({ nodeId: 'a' });
    expect(same.refusal).toContain('second object');
    const locked = resolveBlendToolClick(doc, armed.pending, { nodeId: 'locked' });
    expect(locked.ok).toBe(false);
    if (!locked.ok) expect(locked.refusal).toContain('locked');
    const openAnchor = resolveBlendToolClick(doc, armed.pending, {
      nodeId: 'open',
      anchor: { subpath: 0, anchor: 0 },
    });
    expect(openAnchor.ok).toBe(false);
    if (!openAnchor.ok) expect(openAnchor.refusal).toContain('closed path');
    const missing = resolveBlendToolClick(doc, null, { nodeId: 'nope' });
    expect(missing.ok).toBe(false);
    const badAnchor = resolveBlendToolClick(doc, null, {
      nodeId: 'a',
      anchor: { subpath: 0, anchor: 99 },
    });
    expect(badAnchor.ok).toBe(false);
  });

  test('handles flag closed-path anchors and correspondence can be re-set/cleared', () => {
    const doc = docWith(square('a', 0), square('b', 300), openPath('open'));
    expect(blendAnchorHandles(doc, 'a')).toHaveLength(4);
    expect(blendAnchorHandles(doc, 'a')[1]).toEqual({
      subpath: 0,
      anchor: 1,
      point: { x: 100, y: 0 },
      correspondence: true,
    });
    expect(blendAnchorHandles(doc, 'open')[0]?.correspondence).toBe(false);
    expect(blendAnchorHandles(doc, 'missing')).toEqual([]);

    const armed = resolveBlendToolClick(doc, null, { nodeId: 'a' });
    if (!armed.ok || armed.state !== 'awaiting-second') throw new Error('not armed');
    const made = resolveBlendToolClick(doc, armed.pending, { nodeId: 'b' });
    if (!made.ok || made.state !== 'made') throw new Error('not made');
    const set = setBlendCorrespondence(made.document, made.blendId, {
      first: { subpath: 0, anchor: 3 },
      second: { subpath: 0, anchor: 1 },
    });
    if (!set.ok) throw new Error(set.refusal);
    const blend = set.document.nodes.find((n) => n.id === made.blendId);
    if (blend?.kind !== 'group') throw new Error('no blend');
    expect(blend.blend?.anchorStart).toEqual({
      first: { subpath: 0, anchor: 3 },
      second: { subpath: 0, anchor: 1 },
    });
    const bad = setBlendCorrespondence(set.document, made.blendId, {
      first: { subpath: 0, anchor: 42 },
      second: { subpath: 0, anchor: 0 },
    });
    expect(bad.ok).toBe(false);
    const cleared = setBlendCorrespondence(set.document, made.blendId, null);
    if (!cleared.ok) throw new Error(cleared.refusal);
    const clearedBlend = cleared.document.nodes.find((n) => n.id === made.blendId);
    if (clearedBlend?.kind !== 'group') throw new Error('no blend');
    expect(clearedBlend.blend?.anchorStart).toBeUndefined();
  });

  test('rotateSubpathStart wraps and leaves open paths unchanged', () => {
    const closed = {
      closed: true,
      anchors: [{ point: { x: 0, y: 0 } }, { point: { x: 1, y: 0 } }, { point: { x: 1, y: 1 } }],
    };
    expect(rotateSubpathStart(closed, 1).anchors.map((a) => a.point.x)).toEqual([1, 1, 0]);
    expect(rotateSubpathStart(closed, 4).anchors.map((a) => a.point.x)).toEqual([1, 1, 0]);
    expect(rotateSubpathStart(closed, -1).anchors.map((a) => a.point.x)).toEqual([1, 0, 1]);
    const open = { closed: false, anchors: closed.anchors };
    expect(rotateSubpathStart(open, 1)).toBe(open);
  });
});
