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
  applyScaleWithToggles,
  permuteRadiiForFlip,
  scaleEffectSizes,
} from '../../../plugins/vector/functions/illustrator/scale-corners-effects';
const rounded = (id: string): VectorNode =>
  ({
    kind: 'shape',
    id,
    name: id,
    shape: 'rect',
    x: 0,
    y: 0,
    width: 100,
    height: 50,
    live: { cornerRadii: [4, 8, 12, 16] },
    appearance: {
      opacity: 1,
      items: [],
      effects: [
        { id: 'rc', kind: 'round-corners', visible: true, radius: 6 },
        {
          id: 'ds',
          kind: 'drop-shadow',
          visible: true,
          opacity: 0.5,
          offsetX: 3,
          offsetY: -2,
          blur: 5,
          color: '#000000',
          blendMode: 'multiply',
        },
        { id: 'tw', kind: 'twist', visible: true, angle: 30 },
      ],
    },
    visible: true,
    locked: false,
  }) as VectorNode;

const docWith = (...nodes: VectorNode[]) => ({ ...createDocument('t'), nodes });
const radiiOf = (node: VectorNode | undefined) =>
  node?.kind === 'shape' ? node.live?.cornerRadii : undefined;

describe('scale corners/effects toggles', () => {
  test('defaults: corners scale, effects keep point values', () => {
    const result = applyScaleWithToggles(docWith(rounded('a')), ['a'], {
      kind: 'scale',
      scaleX: 200,
      scaleY: 200,
    });
    if (!result.ok) throw new Error(result.refusal);
    expect(radiiOf(result.document.nodes[0])).toEqual([8, 16, 24, 32]);
    expect(result.cornersRestored).toBe(0);
    expect(result.effectsScaled).toBe(0);
    const effects = result.document.nodes[0]?.appearance.effects ?? [];
    expect(effects[0]).toMatchObject({ radius: 6 });
  });

  test('corners off restores exact radii; flip permutes them', () => {
    const plain = applyScaleWithToggles(
      docWith(rounded('a')),
      ['a'],
      { kind: 'scale', scaleX: 50, scaleY: 300 },
      { scaleCorners: false },
    );
    if (!plain.ok) throw new Error(plain.refusal);
    expect(radiiOf(plain.document.nodes[0])).toEqual([4, 8, 12, 16]);
    expect(plain.cornersRestored).toBe(1);

    const flipped = applyScaleWithToggles(
      docWith(rounded('a')),
      ['a'],
      { kind: 'scale', scaleX: -100, scaleY: 100 },
      { scaleCorners: false },
    );
    if (!flipped.ok) throw new Error(flipped.refusal);
    expect(radiiOf(flipped.document.nodes[0])).toEqual([8, 4, 16, 12]);
    expect(permuteRadiiForFlip([4, 8, 12, 16], true, true)).toEqual([12, 16, 4, 8]);
  });

  test('effects on scales absolute sizes, axis fields follow their axis', () => {
    const result = applyScaleWithToggles(
      docWith(rounded('a')),
      ['a'],
      { kind: 'scale', scaleX: 200, scaleY: 50 },
      { scaleEffects: true },
    );
    if (!result.ok) throw new Error(result.refusal);
    // iso = sqrt(2 * 0.5) = 1, so radius/blur hold; offsets follow axes.
    expect(result.effectsScaled).toBe(2);
    const effects = result.document.nodes[0]?.appearance.effects ?? [];
    expect(effects[0]).toMatchObject({ radius: 6 });
    expect(effects[1]).toMatchObject({ offsetX: 6, offsetY: -1, blur: 5 });
    expect(effects[2]).toMatchObject({ angle: 30 });

    const doubled = scaleEffectSizes(
      { id: 'op', kind: 'offset-path', visible: true, offset: 4, join: 'round' },
      2,
      2,
      2,
    );
    expect(doubled).toMatchObject({ offset: 8 });
    const relative = scaleEffectSizes(
      {
        id: 'cs',
        kind: 'convert-to-shape',
        visible: true,
        shape: 'ellipse',
        mode: 'relative',
        width: 10,
        height: 10,
        radius: 2,
      },
      2,
      2,
      2,
    );
    expect(relative).toMatchObject({ width: 10, height: 10, radius: 2 });
  });

  test('copy pairs adjustments to the copy, original untouched', () => {
    const result = applyScaleWithToggles(
      docWith(rounded('a')),
      ['a'],
      { kind: 'scale', scaleX: 200, scaleY: 200 },
      { copy: true, scaleCorners: false, scaleEffects: true },
    );
    if (!result.ok) throw new Error(result.refusal);
    expect(result.document.nodes).toHaveLength(2);
    const copy = result.document.nodes.find((n) => n.id === result.nodeIds[0]);
    expect(radiiOf(copy)).toEqual([4, 8, 12, 16]);
    expect(copy?.appearance.effects?.[0]).toMatchObject({ radius: 12 });
    const original = result.document.nodes.find((n) => n.id === 'a');
    expect(original?.appearance.effects?.[0]).toMatchObject({ radius: 6 });
  });

  test('group children adjust; degenerate scales refuse by name', () => {
    const group = {
      kind: 'group',
      id: 'g',
      name: 'g',
      children: [rounded('inner')],
      appearance: { opacity: 1, items: [] },
      visible: true,
      locked: false,
    } as VectorNode;
    const result = applyScaleWithToggles(
      docWith(group),
      ['g', 'missing'],
      { kind: 'scale', scaleX: 200, scaleY: 200 },
      { scaleCorners: false },
    );
    if (!result.ok) throw new Error(result.refusal);
    expect(result.unknownIds).toEqual(['missing']);
    expect(result.cornersRestored).toBe(1);
    const child =
      result.document.nodes[0]?.kind === 'group'
        ? result.document.nodes[0].children[0]
        : undefined;
    expect(radiiOf(child)).toEqual([4, 8, 12, 16]);

    expect(
      applyScaleWithToggles(docWith(rounded('a')), ['a'], {
        kind: 'scale',
        scaleX: 0,
        scaleY: 100,
      }),
    ).toEqual({ ok: false, refusal: 'zero-scale' });
    expect(
      applyScaleWithToggles(docWith(rounded('a')), ['nope'], {
        kind: 'scale',
        scaleX: 100,
        scaleY: 100,
      }),
    ).toEqual({ ok: false, refusal: 'no-such-nodes' });
  });
});
