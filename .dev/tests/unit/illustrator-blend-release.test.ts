import {
  describe,
  expect,
  test,
} from 'bun:test';
import {
  blendReleaseAvailability,
  releaseBlend,
} from '../../../plugins/vector/functions/illustrator/blend-release';
import {
  defaultBlend,
  makeBlend,
} from '../../../plugins/vector/functions/illustrator/containers';
import {
  createDocument,
  type VectorDocument,
  type VectorNode,
} from '../../../plugins/vector/functions/illustrator/model';
const rect = (id: string, x: number): VectorNode =>
  ({
    kind: 'shape',
    id,
    name: id,
    shape: 'rect',
    x,
    y: 0,
    width: 40,
    height: 40,
    appearance: { opacity: 1, items: [] },
    visible: true,
    locked: false,
  }) as VectorNode;

const blendGroup = (id: string, patch: Record<string, unknown> = {}): VectorNode =>
  ({
    kind: 'group',
    id,
    name: id,
    children: [rect(`${id}-a`, 0), rect(`${id}-b`, 100)],
    blend: defaultBlend(),
    appearance: { opacity: 1, items: [] },
    visible: true,
    locked: false,
    ...patch,
  }) as VectorNode;

const docWith = (...nodes: VectorNode[]): VectorDocument => ({ ...createDocument('t'), nodes });
const ids = (doc: VectorDocument) => doc.nodes.map((node) => node.id);

describe('blend release (PLAN row 40)', () => {
  test('releases sources in place, ids and stacking order preserved', () => {
    const doc = docWith(rect('before', -80), blendGroup('blend-1'), rect('after', 200));
    const result = releaseBlend(doc, ['blend-1']);
    expect(result.refusal).toBeNull();
    expect(result.releasedIds).toEqual(['blend-1']);
    expect(result.restoredIds).toEqual(['blend-1-a', 'blend-1-b']);
    expect(result.spineIds).toEqual([]);
    expect(result.wrapperIds).toEqual([]);
    expect(ids(result.document)).toEqual(['before', 'blend-1-a', 'blend-1-b', 'after']);
    // Input document untouched.
    expect(ids(doc)).toEqual(['before', 'blend-1', 'after']);
  });

  test('make then release round-trips the original sources', () => {
    const made = makeBlend(docWith(rect('a', 0), rect('b', 100)), ['a', 'b'], defaultBlend());
    const group = made.nodes[0];
    if (!group) throw new Error('blend group missing');
    const result = releaseBlend(made, [group.id]);
    expect(result.refusal).toBeNull();
    expect(ids(result.document)).toEqual(['a', 'b']);
  });

  test('custom spine returns as an editable stroked path after the sources', () => {
    const spine = [
      {
        closed: false,
        anchors: [{ point: { x: 20, y: 20 } }, { point: { x: 120, y: 60 } }],
      },
    ];
    const doc = docWith(
      blendGroup('blend-1', { blend: { ...defaultBlend(), spine }, layerId: 'layer-9' }),
    );
    const result = releaseBlend(doc, ['blend-1']);
    expect(result.refusal).toBeNull();
    expect(result.spineIds).toHaveLength(1);
    expect(ids(result.document)).toEqual(['blend-1-a', 'blend-1-b', result.spineIds[0] as string]);
    const spineNode = result.document.nodes[2];
    expect(spineNode?.kind).toBe('path');
    if (spineNode?.kind === 'path') {
      expect(spineNode.subpaths).toEqual(spine);
      expect(spineNode.appearance.items[0]?.kind).toBe('stroke');
      expect(spineNode.layerId).toBe('layer-9');
    }
    // Sources inherit the container layer; the stored spine is not aliased.
    expect(result.document.nodes[0]).toMatchObject({ layerId: 'layer-9' });
    if (spineNode?.kind === 'path') spineNode.subpaths[0]?.anchors.splice(0, 1);
    const original = doc.nodes[0];
    if (original?.kind === 'group') expect(original.blend?.spine?.[0]?.anchors).toHaveLength(2);
  });

  test('releases nested and multiple blends in one step', () => {
    const outer: VectorNode = {
      kind: 'group',
      id: 'outer',
      name: 'outer',
      children: [blendGroup('inner'), rect('sibling', 300)],
      appearance: { opacity: 1, items: [] },
      visible: true,
      locked: false,
    } as VectorNode;
    const doc = docWith(outer, blendGroup('top'));
    const result = releaseBlend(doc, ['inner', 'top']);
    expect(result.refusal).toBeNull();
    expect(result.restoredIds).toEqual(['inner-a', 'inner-b', 'top-a', 'top-b']);
    expect(ids(result.document)).toEqual(['outer', 'top-a', 'top-b']);
    const outerAfter = result.document.nodes[0];
    if (outerAfter?.kind === 'group')
      expect(outerAfter.children.map((node) => node.id)).toEqual(['inner-a', 'inner-b', 'sibling']);
  });

  test('non-trivial container appearance is kept in a plain wrapper', () => {
    const doc = docWith(
      blendGroup('blend-1', { appearance: { opacity: 0.5, items: [] }, visible: false }),
    );
    const result = releaseBlend(doc, ['blend-1']);
    expect(result.refusal).toBeNull();
    expect(result.wrapperIds).toHaveLength(1);
    const wrapper = result.document.nodes[0];
    expect(wrapper?.kind).toBe('group');
    if (wrapper?.kind === 'group') {
      expect(wrapper.blend).toBeUndefined();
      expect(wrapper.appearance.opacity).toBe(0.5);
      expect(wrapper.visible).toBe(false);
      expect(wrapper.children.map((node) => node.id)).toEqual(['blend-1-a', 'blend-1-b']);
    }
  });

  test('named refusals are all-or-nothing, document untouched', () => {
    const doc = docWith(
      rect('plain', 0),
      blendGroup('locked-blend', { locked: true }),
      blendGroup('good'),
    );
    const cases: Array<[string[], string]> = [
      [[], 'Select a blend to release.'],
      [['good', 'good'], 'requested twice'],
      [['missing'], 'no longer exists'],
      [['plain'], 'is not a blend'],
      [['locked-blend'], 'is locked'],
      [['good', 'plain'], 'is not a blend'],
    ];
    for (const [request, fragment] of cases) {
      const result = releaseBlend(doc, request);
      expect(result.refusal).toContain(fragment);
      expect(result.document).toBe(doc);
      expect(result.releasedIds).toEqual([]);
    }
  });

  test('refuses locked ancestors, dual-role containers and broken blends', () => {
    const lockedOuter: VectorNode = {
      kind: 'group',
      id: 'locked-outer',
      name: 'locked-outer',
      children: [blendGroup('inner')],
      appearance: { opacity: 1, items: [] },
      visible: true,
      locked: true,
    } as VectorNode;
    expect(releaseBlend(docWith(lockedOuter), ['inner']).refusal).toContain('inside locked group');
    const dual = blendGroup('dual', { clip: true });
    expect(releaseBlend(docWith(dual), ['dual']).refusal).toContain('clipping group');
    const broken = blendGroup('broken', { children: [rect('only', 0)] });
    expect(releaseBlend(docWith(broken), ['broken']).refusal).toContain('needs two');
    const nestedBlend = blendGroup('parent', { children: [blendGroup('child'), rect('b', 9)] });
    expect(releaseBlend(docWith(nestedBlend), ['parent', 'child']).refusal).toContain(
      'one level at a time',
    );
  });

  test('availability reports label, counts and disabled reasons', () => {
    const spine = [{ closed: false, anchors: [{ point: { x: 0, y: 0 } }] }];
    const doc = docWith(
      blendGroup('one', { blend: { ...defaultBlend(), spine } }),
      blendGroup('two'),
      rect('plain', 0),
    );
    expect(blendReleaseAvailability(doc, [])).toMatchObject({
      enabled: false,
      label: 'Release Blend',
      reason: 'Select a blend to release.',
    });
    expect(blendReleaseAvailability(doc, ['one', 'two', 'one'])).toEqual({
      enabled: true,
      label: 'Release 2 Blends',
      reason: null,
      blendIds: ['one', 'two'],
      sourceCount: 4,
      spineCount: 1,
    });
    expect(blendReleaseAvailability(doc, ['plain'])).toMatchObject({
      enabled: false,
      reason: '"plain" is not a blend.',
      blendIds: [],
    });
  });
});
