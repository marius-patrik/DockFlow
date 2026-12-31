import { describe, expect, test } from 'bun:test';
import { alignBounds } from '@dockflow/plugin-vector/functions/illustrator/align-bounds';
import { alignCatalogue } from '@dockflow/plugin-vector/functions/illustrator/align-catalogue';
import { alignObjects } from '@dockflow/plugin-vector/functions/illustrator/align-objects';
import { distributeObjects } from '@dockflow/plugin-vector/functions/illustrator/distribute-objects';
import {
  createDocument,
  fillItem,
  nodeBounds,
  solidPaint,
  type VectorDocument,
  type VectorNode,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { snapToPixelGrid } from '@dockflow/plugin-vector/functions/illustrator/snap-to-pixel-grid';

const shape = (id: string, x: number, y: number, w = 40, h = 20): VectorNode => ({
  kind: 'shape',
  id,
  name: id,
  shape: 'rect',
  x,
  y,
  width: w,
  height: h,
  appearance: { items: [fillItem(solidPaint('#ff0000'))], opacity: 1 },
  visible: true,
  locked: false,
});

const docWith = (nodes: VectorNode[]): VectorDocument => ({ ...createDocument(), nodes });
const boundsOf = (doc: VectorDocument, id: string) =>
  nodeBounds(doc.nodes.find((n) => n.id === id) as VectorNode);

describe('illustrator align system (§13)', () => {
  test('align to selection, key object stays put, artboard centres', () => {
    const doc = docWith([shape('a', 10, 10), shape('b', 100, 60), shape('c', 200, 30)]);
    const left = alignObjects(doc, ['a', 'b', 'c'], 'left');
    expect(boundsOf(left.document, 'b').x).toBeCloseTo(10);
    expect(left.reference?.x).toBe(10);

    const key = alignObjects(doc, ['a', 'b', 'c'], 'centre-y', {
      target: 'key-object',
      keyNodeId: 'b',
    });
    expect(boundsOf(key.document, 'b').y).toBeCloseTo(60);
    expect(boundsOf(key.document, 'a').y).toBeCloseTo(60);
    expect(key.movedIds.sort()).toEqual(['a', 'c']);

    const board = alignObjects(doc, ['a'], 'centre-x', { target: 'artboard' });
    expect(boundsOf(board.document, 'a').x).toBeCloseTo(380); // (800-40)/2
    const bottom = alignObjects(doc, ['a'], 'bottom', { target: 'artboard' });
    expect(boundsOf(bottom.document, 'a').y).toBeCloseTo(580);
  });

  test('locked nodes never move; pixel grid snaps results', () => {
    const locked = { ...shape('a', 10.4, 10), locked: true };
    const doc = docWith([locked, shape('b', 100.6, 60)]);
    const result = alignObjects(doc, ['a', 'b'], 'left', { pixelGrid: true });
    expect(boundsOf(result.document, 'a').x).toBeCloseTo(10.4);
    expect(boundsOf(result.document, 'b').x).toBeCloseTo(10);
    const snapped = snapToPixelGrid(docWith([shape('a', 10.4, 9.6)]), ['a']);
    expect(boundsOf(snapped.document, 'a').x).toBeCloseTo(10);
    expect(boundsOf(snapped.document, 'a').y).toBeCloseTo(10);
  });

  test('distribute edges equal gaps, centres even, spacing fixed from key', () => {
    const doc = docWith([shape('a', 0, 0), shape('b', 60, 0), shape('c', 200, 0)]);
    const edges = distributeObjects(doc, ['a', 'b', 'c'], 'horizontal', { by: 'edges' });
    // span 0..240, sizes 120, gap = 60
    expect(edges.gap).toBeCloseTo(60);
    expect(boundsOf(edges.document, 'b').x).toBeCloseTo(100);

    const centres = distributeObjects(doc, ['a', 'b', 'c'], 'horizontal', { by: 'centres' });
    expect(boundsOf(centres.document, 'b').x).toBeCloseTo(100); // centre 120

    const spaced = distributeObjects(doc, ['a', 'b', 'c'], 'horizontal', {
      spacing: 10,
      keyNodeId: 'b',
    });
    expect(boundsOf(spaced.document, 'b').x).toBeCloseTo(60);
    expect(boundsOf(spaced.document, 'c').x).toBeCloseTo(110);
    expect(boundsOf(spaced.document, 'a').x).toBeCloseTo(10);
    expect(spaced.gap).toBe(10);
  });

  test('distribute across artboard and vertical axis', () => {
    const doc = docWith([shape('a', 0, 0), shape('b', 0, 100)]);
    const result = distributeObjects(doc, ['a', 'b'], 'vertical', {
      target: 'artboard',
      by: 'edges',
    });
    expect(boundsOf(result.document, 'a').y).toBeCloseTo(0);
    expect(boundsOf(result.document, 'b').y).toBeCloseTo(580);
  });

  test('glyph bounds measure text, catalogue lists options', () => {
    const text: VectorNode = {
      kind: 'text',
      id: 't',
      name: 't',
      text: 'Hello',
      x: 50,
      y: 100,
      fontSize: 20,
      mode: 'area',
      width: 300,
      height: 80,
      appearance: { items: [fillItem(solidPaint('#000000'))], opacity: 1 },
      visible: true,
      locked: false,
    };
    expect(alignBounds(text, 'geometric').width).toBe(300);
    const glyph = alignBounds(text, 'glyph');
    expect(glyph.width).toBeCloseTo(55);
    expect(glyph.y).toBeCloseTo(100 - 14.4);
    const doc = docWith([text, shape('a', 0, 0)]);
    const aligned = alignObjects(doc, ['t', 'a'], 'left', { bounds: 'glyph' });
    expect(boundsOf(aligned.document, 't').x).toBeCloseTo(0);
    expect(alignCatalogue().targets).toContain('key-object');
  });
});
