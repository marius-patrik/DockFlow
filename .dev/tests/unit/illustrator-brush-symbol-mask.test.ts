import { describe, expect, test } from 'bun:test';
import { applySymbolismTool } from '@dockflow/plugin-vector/functions/illustrator/apply-symbolism-tool';
import { blendChannel } from '@dockflow/plugin-vector/functions/illustrator/blend-channel';
import {
  applyBrush,
  calligraphicSubpaths,
  createBrush,
  deleteUnusedBrushes,
  expandBrushStrokes,
  expandStrokeItem,
  widthAt,
  widthOutlineSubpaths,
} from '@dockflow/plugin-vector/functions/illustrator/brushes';
import { createSymbolFromSelection } from '@dockflow/plugin-vector/functions/illustrator/create-symbol-from-selection';
import { deleteUnusedSymbols } from '@dockflow/plugin-vector/functions/illustrator/delete-unused-symbols';
import {
  evaluateDocument,
  expandAppearance,
} from '@dockflow/plugin-vector/functions/illustrator/evaluate';
import { expandSymbolSet } from '@dockflow/plugin-vector/functions/illustrator/expand-symbol-set';
import { flattenTransparency } from '@dockflow/plugin-vector/functions/illustrator/flatten-transparency';
import { makeClippingMask } from '@dockflow/plugin-vector/functions/illustrator/make-clipping-mask';
import { makeOpacityMask } from '@dockflow/plugin-vector/functions/illustrator/make-opacity-mask';
import {
  createDocument,
  defaultAppearance,
  defaultBrush,
  defaultStrokeStyle,
  fillItem,
  nodeBounds,
  solidPaint,
  strokeItem,
  type VectorDocument,
  type VectorNode,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { placeSymbolInstance } from '@dockflow/plugin-vector/functions/illustrator/place-symbol-instance';
import { releaseClippingMask } from '@dockflow/plugin-vector/functions/illustrator/release-clipping-mask';
import { releaseOpacityMask } from '@dockflow/plugin-vector/functions/illustrator/release-opacity-mask';
import { replaceSymbolInstances } from '@dockflow/plugin-vector/functions/illustrator/replace-symbol-instances';
import { setTransparency } from '@dockflow/plugin-vector/functions/illustrator/set-transparency';
import { symbolInstanceCount } from '@dockflow/plugin-vector/functions/illustrator/symbol-instance-count';

const rect = (id: string, x: number, y: number, color = '#e03131'): VectorNode => ({
  kind: 'shape',
  id,
  name: id,
  shape: 'rect',
  x,
  y,
  width: 100,
  height: 80,
  appearance: { items: [fillItem(solidPaint(color))], opacity: 1 },
  visible: true,
  locked: false,
});
const line = (id: string): VectorNode => ({
  kind: 'path',
  id,
  name: id,
  subpaths: [
    {
      closed: false,
      anchors: [{ point: { x: 0, y: 50 } }, { point: { x: 200, y: 50 } }],
    },
  ],
  appearance: { items: [strokeItem(solidPaint('#1c1c1e'), 2)], opacity: 1 },
  visible: true,
  locked: false,
});
const docWith = (nodes: VectorNode[]): VectorDocument => ({ ...createDocument(), nodes });

describe('brushes', () => {
  test('calligraphic outline widens with diameter and angle', () => {
    const brush = { ...defaultBrush('calligraphic'), diameter: 20, angle: 90, roundness: 100 };
    const subpaths = calligraphicSubpaths(
      [{ closed: false, anchors: [{ point: { x: 0, y: 0 } }, { point: { x: 100, y: 0 } }] }],
      brush,
      defaultStrokeStyle(2),
    );
    const ys = subpaths[0]!.anchors.map((a) => a.point.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(15);
  });

  test('width points interpolate and outline tapers', () => {
    const points = [
      { position: 0, width: 0 },
      { position: 0.5, width: 20 },
      { position: 1, width: 0 },
    ];
    expect(widthAt(points, 0.5, 2).left).toBe(10);
    expect(widthAt(points, 0, 2).left).toBe(0);
    const outline = widthOutlineSubpaths(
      [{ closed: false, anchors: [{ point: { x: 0, y: 0 } }, { point: { x: 100, y: 0 } }] }],
      { ...defaultStrokeStyle(2), widthPoints: points },
    );
    expect(outline[0]!.closed).toBe(true);
    expect(outline[0]!.anchors.length).toBe(70);
  });

  test('scatter/art/pattern/bristle brushes expand deterministically', () => {
    for (const kind of ['scatter', 'art', 'pattern'] as const) {
      const created = createBrush(docWith([rect('art', 0, 0), line('path')]), kind, kind, ['art']);
      const applied = applyBrush(created.document, ['path'], created.brush.id);
      const node = applied.nodes.find((n) => n.id === 'path') as VectorNode;
      const item = node.appearance.items.find((i) => i.kind === 'stroke');
      const expanded = expandStrokeItem(applied, node, item as never);
      expect(expanded?.length).toBeGreaterThan(0);
      const again = expandStrokeItem(applied, node, item as never);
      expect(JSON.stringify(expanded?.map((n) => nodeBounds(n)))).toBe(
        JSON.stringify(again?.map((n) => nodeBounds(n))),
      );
    }
    const doc = docWith([line('path')]);
    const bristle = doc.brushes.find((b) => b.kind === 'bristle') as never;
    const applied = applyBrush(doc, ['path'], (bristle as { id: string }).id);
    const expanded = expandBrushStrokes(applied, ['path']);
    expect(expanded.nodes.length).toBeGreaterThan(0);
    expect(expanded.nodes[0]!.kind).toBe('path');
  });

  test('delete unused brushes keeps applied ones', () => {
    const doc = applyBrush(docWith([line('path')]), ['path'], 'brush-calligraphic-6pt');
    const cleaned = deleteUnusedBrushes(doc);
    expect(cleaned.brushes.map((b) => b.id)).toEqual(['brush-calligraphic-6pt']);
  });
});

describe('symbols', () => {
  test('create from selection, place, count, replace, delete unused', () => {
    const created = createSymbolFromSelection(
      docWith([rect('a', 10, 10)]),
      ['a'],
      'Box',
      'dynamic',
    );
    expect(created.document.nodes[0]!.kind).toBe('symbol');
    expect(symbolInstanceCount(created.document, created.symbol.id)).toBe(1);
    const placed = placeSymbolInstance(created.document, created.symbol.id, { x: 300, y: 200 });
    expect(symbolInstanceCount(placed.document, created.symbol.id)).toBe(2);
    const replaced = replaceSymbolInstances(placed.document, [placed.instanceId], 'symbol-star');
    expect(symbolInstanceCount(replaced, 'symbol-star')).toBe(1);
    const cleaned = deleteUnusedSymbols(replaced);
    expect(cleaned.symbols.some((s) => s.id === 'symbol-badge')).toBe(false);
  });

  test('dynamic overrides recolor evaluated artwork; static ignores them', () => {
    const created = createSymbolFromSelection(docWith([rect('a', 0, 0)]), ['a'], 'Box', 'dynamic');
    const instance = created.document.nodes[0]!;
    const doc: VectorDocument = {
      ...created.document,
      nodes: [{ ...instance, overrides: { fillColor: '#1971c2' } } as VectorNode],
    };
    const evaluated = evaluateDocument(doc);
    const fill = evaluated[0]!.node.appearance.items.find((i) => i.kind === 'fill');
    expect(fill?.paint).toEqual({ type: 'solid', color: '#1971c2' });
  });

  test('symbolism sprayer makes a set; sizer/spinner act inside diameter', () => {
    const doc = docWith([]);
    const sprayed = applySymbolismTool(
      doc,
      'sprayer',
      { x: 200, y: 200 },
      {
        diameter: 200,
        intensity: 50,
        density: 50,
        symbolId: 'symbol-star',
      },
    );
    const set = sprayed.document.nodes[0]!;
    expect(set.kind).toBe('group');
    if (set.kind === 'group') expect(set.children.length).toBe(12);
    const expanded = expandSymbolSet(sprayed.document, [sprayed.setId as string]);
    expect(expanded.nodes.length).toBe(12);
    const sized = applySymbolismTool(
      expanded,
      'sizer',
      { x: 200, y: 200 },
      {
        diameter: 400,
        intensity: 100,
        density: 50,
      },
    );
    const before = expanded.nodes[0]!;
    const after = sized.document.nodes[0]!;
    if (before.kind === 'symbol' && after.kind === 'symbol') {
      expect(after.width).toBeGreaterThan(before.width);
    }
  });

  test('expand appearance breaks symbol link to group', () => {
    const placed = placeSymbolInstance(docWith([]), 'symbol-badge', { x: 100, y: 100 });
    const expanded = expandAppearance(placed.document, [placed.instanceId]);
    expect(expanded.nodes[0]!.kind).toBe('group');
  });
});

describe('masks and transparency', () => {
  test('clipping mask groups, evaluates clipped, releases', () => {
    const doc = docWith([rect('art', 0, 0), rect('clip', 20, 20, '#ffffff')]);
    const masked = makeClippingMask(doc, ['art', 'clip']);
    expect(masked.nodes[0]!.kind).toBe('group');
    const evaluated = evaluateDocument(masked);
    expect(evaluated.length).toBe(1);
    expect(evaluated[0]!.clipPolygons?.length).toBe(1);
    const released = releaseClippingMask(masked, [masked.nodes[0]!.id]);
    expect(released.nodes.length).toBe(2);
  });

  test('opacity mask carries luminance shapes and releases', () => {
    const doc = docWith([rect('art', 0, 0), rect('mask', 0, 0, '#808080')]);
    const masked = makeOpacityMask(doc, ['art', 'mask']);
    const evaluated = evaluateDocument(masked);
    expect(evaluated[0]!.maskShapes![0]!.luminance).toBeGreaterThan(0.4);
    expect(evaluated[0]!.maskShapes![0]!.luminance).toBeLessThan(0.6);
    const released = releaseOpacityMask(masked, [masked.nodes[0]!.id]);
    expect(released.nodes.length).toBe(2);
  });

  test('transparency settings and blend math', () => {
    const doc = setTransparency(docWith([rect('a', 0, 0)]), ['a'], {
      opacity: 0.5,
      blendMode: 'multiply',
      isolateBlending: true,
    });
    expect(doc.nodes[0]!.appearance.opacity).toBe(0.5);
    expect(doc.nodes[0]!.appearance.blendMode).toBe('multiply');
    expect(blendChannel('multiply', 0.5, 0.5)).toBe(0.25);
    expect(blendChannel('screen', 0.5, 0.5)).toBe(0.75);
    expect(blendChannel('difference', 0.8, 0.3)).toBeCloseTo(0.5);
    expect(blendChannel('color-burn', 0.5, 0.5)).toBe(0);
    expect(blendChannel('exclusion', 0.5, 0.5)).toBe(0.5);
  });

  test('flatten transparency evaluates symbols and keeps clip groups', () => {
    const placed = placeSymbolInstance(
      docWith([rect('art', 0, 0), rect('clip', 10, 10)]),
      'symbol-star',
      {
        x: 300,
        y: 300,
      },
    );
    const masked = makeClippingMask(placed.document, ['art', 'clip']);
    const flat = flattenTransparency(masked, 'high');
    expect(flat.nodes.some((n) => n.kind === 'symbol')).toBe(false);
    expect(flat.nodes.some((n) => n.kind === 'group' && n.clip)).toBe(true);
    void defaultAppearance;
  });
});
