import {
  describe,
  expect,
  test,
} from 'bun:test';
import { deleteUnusedBrushes } from '../../../plugins/vector/functions/illustrator/brushes';
import {
  type Appearance,
  createDocument,
  defaultBrush,
  solidPaint,
  strokeItem,
  type VectorDocument,
  type VectorNode,
} from '../../../plugins/vector/functions/illustrator/model';
import { unusedBrushIds } from '../../../plugins/vector/functions/illustrator/unused-brush-ids';
const brushAppearance = (brushId: string): Appearance => ({
  items: [{ ...strokeItem(solidPaint('#1c1c1e'), 2), brushId }],
  opacity: 1,
});

const pathWithBrush = (id: string, brushId: string): VectorNode => ({
  kind: 'path',
  id,
  name: id,
  subpaths: [{ closed: false, anchors: [{ point: { x: 0, y: 0 } }, { point: { x: 10, y: 0 } }] }],
  appearance: brushAppearance(brushId),
  visible: true,
  locked: false,
});

const group = (id: string, children: VectorNode[], extra: Partial<VectorNode> = {}): VectorNode =>
  ({
    kind: 'group',
    id,
    name: id,
    children,
    appearance: { items: [], opacity: 1 },
    visible: true,
    locked: false,
    ...extra,
  }) as VectorNode;

const docWithBrushes = (ids: string[]): VectorDocument => ({
  ...createDocument(),
  nodes: [],
  symbols: [],
  graphicStyles: [],
  brushes: ids.map((id) => ({ ...defaultBrush('calligraphic', id), id })),
});

describe('unusedBrushIds', () => {
  test('returns unused ids in document order, deduplicated', () => {
    const doc = docWithBrushes(['a', 'b', 'c', 'b', 'd']);
    doc.nodes = [group('g', [pathWithBrush('p', 'c')]), pathWithBrush('q', 'a')];
    expect(unusedBrushIds(doc)).toEqual(['b', 'd']);
  });

  test('mask, repeat, symbol, style, layer and default references count as used', () => {
    const doc = docWithBrushes(['mask', 'repeat', 'symbol', 'style', 'layer', 'default', 'free']);
    doc.nodes = [
      group('masked', [], {
        opacityMask: {
          nodes: [pathWithBrush('m', 'mask')],
          clip: true,
          invert: false,
          linked: true,
        },
      } as Partial<VectorNode>),
      group('repeated', [], {
        repeat: {
          mode: 'grid',
          count: 4,
          radius: 0,
          angle: 0,
          rows: 2,
          columns: 2,
          spacingX: 10,
          spacingY: 10,
          mirrorOffset: 0,
          brushId: 'repeat',
        },
      } as Partial<VectorNode>),
    ];
    doc.symbols = [
      {
        id: 'sym',
        name: 'Sym',
        kind: 'static',
        exportType: 'graphic',
        registration: 4,
        nodes: [pathWithBrush('s', 'symbol')],
      },
    ];
    doc.graphicStyles = [{ id: 'gs', name: 'GS', appearance: brushAppearance('style') }];
    doc.layers = doc.layers.map((layer, index) =>
      index === 0 ? { ...layer, appearance: brushAppearance('layer') } : layer,
    );
    doc.defaultAppearance = brushAppearance('default');
    expect(unusedBrushIds(doc)).toEqual(['free']);
    expect(deleteUnusedBrushes(doc).brushes.map((brush) => brush.id)).toEqual([
      'mask',
      'repeat',
      'symbol',
      'style',
      'layer',
      'default',
    ]);
  });

  test("another brush's artwork keeps a brush used; self-reference does not", () => {
    const doc = docWithBrushes(['owner', 'referenced', 'selfish']);
    doc.brushes = doc.brushes.map((brush) => {
      if (brush.id === 'owner') {
        return {
          ...brush,
          artwork: {
            subpaths: [],
            appearance: brushAppearance('referenced'),
            width: 10,
            height: 10,
          },
        };
      }
      if (brush.id === 'selfish') {
        return {
          ...brush,
          startArtwork: {
            subpaths: [],
            appearance: brushAppearance('selfish'),
            width: 10,
            height: 10,
          },
        };
      }
      return brush;
    });
    expect(unusedBrushIds(doc)).toEqual(['owner', 'selfish']);
  });

  test('unused is the exact complement of applied brushes for every subset', () => {
    const ids = ['a', 'b', 'c', 'd', 'e'];
    for (let mask = 0; mask < 1 << ids.length; mask++) {
      const applied = ids.filter((_, index) => mask & (1 << index));
      const doc = docWithBrushes(ids);
      doc.nodes = applied.map((id) => pathWithBrush(`p-${id}`, id));
      expect(unusedBrushIds(doc)).toEqual(ids.filter((id) => !applied.includes(id)));
    }
  });
});
