import {
  describe,
  expect,
  test,
} from 'bun:test';
import {
  createDocument,
  type VectorNode,
} from '../../../plugins/vector/functions/illustrator/model';
import {
  applyPuppetPinEdit,
  applyPuppetPinEditToDocument,
  hitTestPuppetPin,
  normalizePuppetPinDepths,
  type PuppetPin,
  puppetPinHandles,
  resolvePuppetPinClick,
} from '../../../plugins/vector/functions/illustrator/puppet-pin-edit';
const bounds = { x: 100, y: 50, width: 200, height: 100 };
const pins: PuppetPin[] = [
  { from: { x: 0.25, y: 0.5 }, to: { x: 0.25, y: 0.5 }, depth: 2 },
  { from: { x: 0.5, y: 0.5 }, to: { x: 0.6, y: 0.4 }, depth: 0 },
  { from: { x: 0.75, y: 0.5 }, to: { x: 0.75, y: 0.5 }, depth: 1 },
];

const rect = (id: string, withPuppet: boolean, locked = false): VectorNode =>
  ({
    kind: 'shape',
    id,
    name: id,
    shape: 'rect',
    x: 100,
    y: 50,
    width: 200,
    height: 100,
    appearance: {
      opacity: 1,
      items: [],
      effects: withPuppet
        ? [
            {
              id: 'fx-puppet',
              visible: true,
              kind: 'puppet-warp',
              pins,
              density: 'normal',
              expansion: 0,
              showMesh: true,
            },
          ]
        : [],
    },
    visible: true,
    locked,
  }) as VectorNode;

const docWith = (...nodes: VectorNode[]) => ({ ...createDocument('t'), nodes });
const docPins = (doc: ReturnType<typeof docWith>, id = 'a') => {
  const node = doc.nodes.find((n) => n.id === id);
  const effect = node?.appearance.effects?.find((e) => e.kind === 'puppet-warp');
  return effect?.kind === 'puppet-warp' ? effect.pins : null;
};

describe('puppet pin handles + hit-testing', () => {
  test('handles draw back-to-front with document coords and moved state', () => {
    const handles = puppetPinHandles(pins, bounds);
    expect(handles.map((h) => h.index)).toEqual([1, 2, 0]);
    expect(handles.map((h) => h.rank)).toEqual([0, 1, 2]);
    expect(handles[2]?.front).toBe(true);
    expect(handles[0]?.point).toEqual({ x: 220, y: 90 });
    expect(handles[0]?.restPoint).toEqual({ x: 200, y: 100 });
    expect(handles[0]?.moved).toBe(true);
    expect(handles[1]?.moved).toBe(false);
  });

  test('overlap click grabs the front pin, empty artwork misses', () => {
    const overlapping: PuppetPin[] = [
      { from: { x: 0.5, y: 0.5 }, to: { x: 0.5, y: 0.5 }, depth: 0 },
      { from: { x: 0.5, y: 0.5 }, to: { x: 0.5, y: 0.5 }, depth: 5 },
    ];
    expect(hitTestPuppetPin(overlapping, bounds, { x: 203, y: 98 })).toBe(1);
    expect(hitTestPuppetPin(pins, bounds, { x: 110, y: 60 })).toBeNull();
  });
});

describe('puppet pin click resolution', () => {
  test('click on a pin grabs it, Alt-click deletes it, empty artwork adds', () => {
    expect(resolvePuppetPinClick(pins, bounds, { x: 150, y: 100 })).toEqual({
      action: 'grab',
      index: 0,
      at: null,
      refusal: null,
    });
    expect(resolvePuppetPinClick(pins, bounds, { x: 150, y: 100 }, { alt: true }).action).toBe(
      'delete',
    );
    const add = resolvePuppetPinClick(pins, bounds, { x: 200, y: 125 });
    expect(add.action).toBe('add');
    expect(add.at).toEqual({ x: 0.5, y: 0.75 });
    expect(add.index).toBe(3);
  });

  test('outside bounds and Alt-click on empty artwork refuse by name', () => {
    expect(resolvePuppetPinClick(pins, bounds, { x: 20, y: 100 }).refusal).toBe(
      'outside-artwork-bounds',
    );
    expect(resolvePuppetPinClick(pins, bounds, { x: 200, y: 125 }, { alt: true }).refusal).toBe(
      'no-pin-at-point',
    );
  });
});

describe('puppet pin edits', () => {
  test('add makes the new pin front-most; move and reset round-trip', () => {
    const added = applyPuppetPinEdit(pins, { kind: 'add', at: { x: 0.1, y: 0.1 } });
    expect(added.refusal).toBeNull();
    expect(added.index).toBe(3);
    expect(added.pins[3]?.depth).toBe(3);
    const moved = applyPuppetPinEdit(added.pins, {
      kind: 'move',
      index: 3,
      to: { x: 0.2, y: 0.3 },
    });
    expect(moved.pins[3]?.to).toEqual({ x: 0.2, y: 0.3 });
    const reset = applyPuppetPinEdit(moved.pins, { kind: 'reset', index: 3 });
    expect(reset.pins[3]?.to).toEqual({ x: 0.1, y: 0.1 });
  });

  test('Shift drag snaps to 45 degrees from the rest position', () => {
    const result = applyPuppetPinEdit([{ from: { x: 0, y: 0 }, to: { x: 0, y: 0 } }], {
      kind: 'move',
      index: 0,
      to: { x: 1, y: 0.2 },
      shift: true,
    });
    expect(result.pins[0]?.to.y).toBeCloseTo(0);
    expect(result.pins[0]?.to.x).toBeCloseTo(Math.hypot(1, 0.2));
  });

  test('depth forward/back/front/back rewrite dense ranks', () => {
    const forward = applyPuppetPinEdit(pins, { kind: 'depth', index: 1, direction: 'forward' });
    expect(forward.pins.map((p) => p.depth)).toEqual([2, 1, 0]);
    const back = applyPuppetPinEdit(forward.pins, { kind: 'depth', index: 0, direction: 'back' });
    expect(back.pins.map((p) => p.depth)).toEqual([0, 2, 1]);
    const front = applyPuppetPinEdit(back.pins, { kind: 'depth', index: 0, direction: 'front' });
    expect(front.pins.map((p) => p.depth)).toEqual([2, 1, 0]);
    const backward = applyPuppetPinEdit(front.pins, {
      kind: 'depth',
      index: 0,
      direction: 'backward',
    });
    expect(backward.pins.map((p) => p.depth)).toEqual([1, 2, 0]);
  });

  test('front/back pins and bad indexes refuse by name, pins unchanged', () => {
    const front = applyPuppetPinEdit(pins, { kind: 'depth', index: 0, direction: 'forward' });
    expect(front.refusal).toBe('pin-already-front');
    expect(applyPuppetPinEdit(pins, { kind: 'depth', index: 1, direction: 'back' }).refusal).toBe(
      'pin-already-back',
    );
    const bad = applyPuppetPinEdit(pins, { kind: 'delete', index: 9 });
    expect(bad.refusal).toBe('pin-index-out-of-range');
    expect(bad.pins).toBe(pins);
  });

  test('delete and clear renumber depths densely', () => {
    const deleted = applyPuppetPinEdit(pins, { kind: 'delete', index: 2 });
    expect(deleted.pins.map((p) => p.depth)).toEqual([1, 0]);
    expect(applyPuppetPinEdit(pins, { kind: 'clear' }).pins).toEqual([]);
    expect(normalizePuppetPinDepths(pins).map((p) => p.depth)).toEqual([2, 0, 1]);
  });
});

describe('puppet pin edits on a document', () => {
  test('depth edit lands on the node effect and returns fresh handles', () => {
    const result = applyPuppetPinEditToDocument(docWith(rect('a', true)), 'a', {
      kind: 'depth',
      index: 1,
      direction: 'front',
    });
    expect(result.refusal).toBeNull();
    expect(docPins(result.document)?.map((p) => p.depth)).toEqual([1, 2, 0]);
    expect(result.handles.at(-1)?.index).toBe(1);
  });

  test('first pin creates the effect with catalogue defaults', () => {
    const result = applyPuppetPinEditToDocument(docWith(rect('a', false)), 'a', {
      kind: 'add',
      at: { x: 0.5, y: 0.5 },
    });
    expect(result.refusal).toBeNull();
    expect(docPins(result.document)).toEqual([
      { from: { x: 0.5, y: 0.5 }, to: { x: 0.5, y: 0.5 }, depth: 0 },
    ]);
    expect(result.handles).toHaveLength(1);
  });

  test('missing node, missing effect, and locked node refuse by name', () => {
    expect(
      applyPuppetPinEditToDocument(docWith(rect('a', true)), 'nope', { kind: 'clear' }).refusal,
    ).toBe('node-not-found');
    expect(
      applyPuppetPinEditToDocument(docWith(rect('a', false)), 'a', { kind: 'clear' }).refusal,
    ).toBe('no-puppet-warp-effect');
    expect(
      applyPuppetPinEditToDocument(docWith(rect('a', true, true)), 'a', { kind: 'clear' }).refusal,
    ).toBe('node-locked');
  });
});
