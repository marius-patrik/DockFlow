import { describe, expect, test } from 'bun:test';
import { defaultPatternPaint } from '@dockflow/plugin-vector/functions/illustrator/default-pattern-paint';
import { evaluateDocument } from '../../../plugins/vector/functions/illustrator/evaluate';
import {
  expandArtwork,
  expandArtworkPlan,
} from '../../../plugins/vector/functions/illustrator/expand-artwork';
import {
  type AppearanceItem,
  createDocument,
  defaultBrush,
  fillItem,
  solidPaint,
  strokeItem,
  type VectorDocument,
  type VectorNode,
} from '../../../plugins/vector/functions/illustrator/model';

const patternFill = (id: string, patch: Partial<AppearanceItem> = {}): AppearanceItem => ({
  id,
  kind: 'fill',
  paint: defaultPatternPaint({ tileWidth: 50, tileHeight: 50, motif: 'dots' }),
  opacity: 1,
  blendMode: 'normal',
  visible: true,
  ...patch,
});

const rect = (
  id: string,
  items: AppearanceItem[],
  patch: Partial<Extract<VectorNode, { kind: 'shape' }>> = {},
): VectorNode => ({
  kind: 'shape',
  shape: 'rect',
  id,
  name: id,
  x: 0,
  y: 0,
  width: 100,
  height: 80,
  appearance: { items, opacity: 1 },
  visible: true,
  locked: false,
  ...patch,
});

const docWith = (nodes: VectorNode[], patch: Partial<VectorDocument> = {}): VectorDocument => ({
  ...createDocument(),
  nodes,
  ...patch,
});

const walk = (nodes: VectorNode[]): VectorNode[] =>
  nodes.flatMap((node) => [node, ...(node.kind === 'group' ? walk(node.children) : [])]);

const at = (nodes: VectorNode[], index: number): VectorNode => {
  const node = nodes[index];
  if (!node) throw new Error(`no node at ${index}`);
  return node;
};

const paints = (doc: VectorDocument) =>
  walk(doc.nodes).flatMap((node) => node.appearance.items.map((item) => item.paint.type));

describe('expand pattern/brush/symbol/live effect §6', () => {
  test('pattern fill expands to clipped tiles, stroke residual keeps stacking place', () => {
    // Items top-first: pattern fill above the solid stroke.
    const node = rect('a', [patternFill('a-pattern'), strokeItem(solidPaint('#000000'), 2)]);
    const doc = docWith([node]);
    const preview = expandArtworkPlan(doc, ['a']);
    expect(preview.ok).toBe(true);
    expect(preview.document).toBe(doc);
    expect(preview.plan[0]?.kinds).toEqual(['pattern']);
    expect(preview.resultIds).toEqual([]);

    const result = expandArtwork(doc, ['a']);
    expect(result.ok).toBe(true);
    expect(result.plan).toEqual(preview.plan);
    expect(result.resultIds).toHaveLength(1);
    expect([...new Set(paints(result.document))]).toEqual(['solid']);
    const wrapper = at(result.document.nodes, 0);
    expect(wrapper.kind).toBe('group');
    if (wrapper.kind !== 'group') throw new Error('wrapper');
    // Bottom-first segments: residual stroke below the pattern tiles.
    expect(wrapper.children[0]?.kind).toBe('shape');
    const clip = at(wrapper.children, 1);
    expect(clip.kind === 'group' && clip.clip).toBe(true);
    if (clip.kind !== 'group') throw new Error('clip');
    expect(clip.children[1]?.name).toBe('Pattern clip');
    const tiles = at(clip.children, 0);
    expect(tiles.kind === 'group' && tiles.children.length).toBeGreaterThan(0);
    // The clipped result still evaluates to renderable artwork.
    expect(evaluateDocument(result.document).length).toBeGreaterThan(0);
    // Original document untouched.
    expect(paints(doc)).toContain('pattern');
  });

  test('brush stroke expands to paths, plain fill stays as residual', () => {
    const brush = { ...defaultBrush('calligraphic', 'Calli'), diameter: 16 };
    const stroke = { ...strokeItem(solidPaint('#1c1c1e'), 2), brushId: brush.id };
    const node = rect('a', [stroke, fillItem(solidPaint('#ff0000'))]);
    const doc = docWith([node], { brushes: [brush] });
    const result = expandArtwork(doc, ['a']);
    expect(result.ok).toBe(true);
    expect(result.plan[0]?.kinds).toEqual(['brush']);
    const all = walk(result.document.nodes);
    expect(all.some((n) => n.appearance.items.some((i) => i.brushId))).toBe(false);
    expect(all.some((n) => n.name === 'Calli stroke')).toBe(true);
    expect(paints(result.document)).toContain('solid');
  });

  test('symbol instance expands recursively, nested pattern artwork included', () => {
    const inner = rect('inner', [patternFill('inner-pattern')]);
    const symbol = {
      id: 'sym-1',
      name: 'Badge',
      kind: 'static' as const,
      exportType: 'graphic' as const,
      registration: 4,
      nodes: [inner],
    };
    const instance: VectorNode = {
      kind: 'symbol',
      id: 'inst',
      name: 'Badge instance',
      symbolId: 'sym-1',
      x: 200,
      y: 100,
      width: 100,
      height: 80,
      appearance: { items: [], opacity: 0.5 },
      visible: true,
      locked: false,
    };
    const doc = docWith([instance], { symbols: [symbol] });
    const result = expandArtwork(doc, ['inst']);
    expect(result.ok).toBe(true);
    expect(result.plan[0]?.kinds).toContain('symbol');
    expect(result.plan[0]?.kinds).toContain('pattern');
    expect(walk(result.document.nodes).some((n) => n.kind === 'symbol')).toBe(false);
    expect([...new Set(paints(result.document))]).toEqual(['solid']);
    expect(result.document.nodes[0]?.appearance.opacity).toBe(0.5);
  });

  test('live effect bakes to paths; rasterize effect refuses all-or-nothing', () => {
    const twisted = rect('a', [fillItem(solidPaint('#00ff00'))]);
    twisted.appearance.effects = [{ id: 'fx1', visible: true, kind: 'twist', angle: 30 }];
    const doc = docWith([twisted]);
    const result = expandArtwork(doc, ['a']);
    expect(result.ok).toBe(true);
    expect(result.plan[0]?.kinds).toEqual(['live-effect']);
    expect(
      walk(result.document.nodes).every((n) => (n.appearance.effects ?? []).length === 0),
    ).toBe(true);
    expect(walk(result.document.nodes).some((n) => n.kind === 'path')).toBe(true);

    const raster = rect('b', [fillItem(solidPaint('#00ff00'))]);
    raster.appearance.effects = [
      {
        id: 'fx2',
        visible: true,
        kind: 'rasterize',
        colorModel: 'rgb',
        resolution: 300,
        background: 'transparent',
        antiAlias: 'art-optimized',
      },
    ];
    const refusedDoc = docWith([raster, rect('c', [patternFill('c-pattern')])]);
    const refused = expandArtwork(refusedDoc, ['b', 'c']);
    expect(refused.ok).toBe(false);
    expect(refused.document).toBe(refusedDoc);
    expect(refused.errors.join(' ')).toContain('rasterize');
    // The expandable sibling was not expanded either.
    expect(paints(refused.document)).toContain('pattern');
  });
});

describe('expand artwork toggles and refusals §6', () => {
  test('kind toggles leave switched-off artwork live and named in the plan', () => {
    const brush = defaultBrush('calligraphic', 'Calli');
    const stroke = { ...strokeItem(solidPaint('#1c1c1e'), 2), brushId: brush.id };
    const node = rect('a', [patternFill('a-pattern'), stroke]);
    const doc = docWith([node], { brushes: [brush] });
    const patternOnly = expandArtwork(doc, ['a'], { brush: false });
    expect(patternOnly.ok).toBe(true);
    expect(patternOnly.plan[0]?.kinds).toEqual(['pattern']);
    expect(
      walk(patternOnly.document.nodes).some((n) => n.appearance.items.some((i) => i.brushId)),
    ).toBe(true);

    const allOff = expandArtwork(doc, ['a'], {
      pattern: false,
      brush: false,
      symbol: false,
      liveEffect: false,
    });
    expect(allOff.ok).toBe(false);
    expect(allOff.document).toBe(doc);

    const plain = docWith([rect('p', [fillItem(solidPaint('#123456'))])]);
    const nothing = expandArtwork(plain, ['p']);
    expect(nothing.ok).toBe(false);
    expect(nothing.errors.join(' ')).toContain('nothing to expand');
  });

  test('group selection expands contents; locked plain contents are left alone', () => {
    const group: VectorNode = {
      kind: 'group',
      id: 'g',
      name: 'Group',
      children: [
        rect('a', [patternFill('a-pattern')]),
        { ...rect('locked-plain', [fillItem(solidPaint('#111111'))]), locked: true },
      ],
      appearance: { items: [], opacity: 1 },
      visible: true,
      locked: false,
    };
    const result = expandArtwork(docWith([group]), ['g', 'a', 'a']);
    expect(result.ok).toBe(true);
    expect(result.warnings.join(' ')).toContain('already covered');
    expect(result.warnings.join(' ')).toContain('duplicate');
    expect([...new Set(paints(result.document))]).toEqual(['solid']);
    expect(walk(result.document.nodes).some((n) => n.id === 'locked-plain')).toBe(true);
  });

  test('symbol set expands its instances and drops the set flag', () => {
    const symbol = {
      id: 'sym-1',
      name: 'Dot',
      kind: 'static' as const,
      exportType: 'graphic' as const,
      registration: 4,
      nodes: [rect('inner', [fillItem(solidPaint('#0000ff'))])],
    };
    const instance = (id: string, x: number): VectorNode => ({
      kind: 'symbol',
      id,
      name: id,
      symbolId: 'sym-1',
      x,
      y: 0,
      width: 100,
      height: 80,
      appearance: { items: [], opacity: 1 },
      visible: true,
      locked: false,
    });
    const set: VectorNode = {
      kind: 'group',
      id: 'set',
      name: 'Set',
      symbolSet: true,
      children: [instance('i1', 0), instance('i2', 150)],
      appearance: { items: [], opacity: 1 },
      visible: true,
      locked: false,
    };
    const result = expandArtwork(docWith([set], { symbols: [symbol] }), ['set']);
    expect(result.ok).toBe(true);
    expect(walk(result.document.nodes).some((n) => n.kind === 'symbol')).toBe(false);
    const top = at(result.document.nodes, 0);
    expect(top.kind === 'group' && top.symbolSet).toBeUndefined();
  });

  test('named refusals: locked, missing, container, pattern stroke, rotated pattern', () => {
    const locked = { ...rect('a', [patternFill('a-pattern')]), locked: true };
    expect(expandArtwork(docWith([locked]), ['a']).errors.join(' ')).toContain('locked');
    expect(expandArtwork(docWith([]), ['nope']).errors.join(' ')).toContain('no object');

    const blend: VectorNode = {
      kind: 'group',
      id: 'blend',
      name: 'Blend',
      blend: { spacing: 'specified-steps', steps: 3, distance: 10, orientation: 'page' },
      children: [
        rect('x', [patternFill('x-pattern')]),
        rect('y', [fillItem(solidPaint('#222222'))]),
      ],
      appearance: { items: [], opacity: 1 },
      visible: true,
      locked: false,
    };
    expect(expandArtwork(docWith([blend]), ['blend']).errors.join(' ')).toContain('blend');

    const patternStroke: AppearanceItem = {
      ...patternFill('s-pattern'),
      kind: 'stroke',
      stroke: strokeItem(solidPaint('#000000'), 4).stroke,
    };
    expect(expandArtwork(docWith([rect('s', [patternStroke])]), ['s']).errors.join(' ')).toContain(
      'pattern stroke',
    );

    const rotated = patternFill('r-pattern');
    if (rotated.paint.type === 'pattern') rotated.paint = { ...rotated.paint, rotation: 45 };
    expect(expandArtwork(docWith([rect('r', [rotated])]), ['r']).errors.join(' ')).toContain(
      'rotated pattern',
    );

    const missingBrush = {
      ...strokeItem(solidPaint('#000000'), 2),
      brushId: 'gone',
    };
    expect(
      expandArtwork(docWith([rect('m', [missingBrush])], { brushes: [] }), ['m']).errors.join(' '),
    ).toContain('missing brush');

    const missingSymbol: VectorNode = {
      kind: 'symbol',
      id: 'ms',
      name: 'ms',
      symbolId: 'gone',
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      appearance: { items: [], opacity: 1 },
      visible: true,
      locked: false,
    };
    expect(
      expandArtwork(docWith([missingSymbol], { symbols: [] }), ['ms']).errors.join(' '),
    ).toContain('missing symbol');
  });

  test('hidden pattern stays live with a warning while the brush expands', () => {
    const brush = defaultBrush('calligraphic', 'Calli');
    const stroke = { ...strokeItem(solidPaint('#1c1c1e'), 2), brushId: brush.id };
    const node = rect('a', [patternFill('a-pattern', { visible: false }), stroke]);
    const result = expandArtwork(docWith([node], { brushes: [brush] }), ['a']);
    expect(result.ok).toBe(true);
    expect(result.warnings.join(' ')).toContain('hidden pattern');
    expect(paints(result.document)).toContain('pattern');
    expect(result.plan[0]?.kinds).toEqual(['brush']);
  });
});
