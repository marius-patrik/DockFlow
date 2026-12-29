import { describe, expect, test } from 'bun:test';
import {
  addSmartArtItem,
  changeSmartArtLayout,
  defaultSmartArt,
  moveSmartArtItem,
  normalizeSmartArt,
  removeSmartArtItem,
  resetSmartArt,
  SMARTART_CATEGORIES,
  SMARTART_LAYOUTS,
  setSmartArtItemLevel,
  setSmartArtItemText,
  smartArtGeometry,
  smartArtSvg,
  smartArtToShapes,
  smartArtToText,
} from '../../../packages/client/src/lib/document/smartart';
import { tiptapToTypst, typstToTiptap } from '../../../packages/server/src/tiptap-typst';

describe('document smartart', () => {
  test('catalogue covers 8 categories × 3 layouts', () => {
    expect(SMARTART_LAYOUTS).toHaveLength(24);
    for (const category of SMARTART_CATEGORIES) {
      expect(SMARTART_LAYOUTS.filter((l) => l.category === category)).toHaveLength(3);
    }
    expect(new Set(SMARTART_LAYOUTS.map((l) => l.id)).size).toBe(24);
  });

  test('every layout renders geometry + svg for its sample items', () => {
    for (const layout of SMARTART_LAYOUTS) {
      const graphic = defaultSmartArt(layout.id);
      const geometry = smartArtGeometry(graphic);
      expect(geometry.nodes.length).toBeGreaterThanOrEqual(graphic.items.length);
      for (const node of geometry.nodes) {
        expect(node.x).toBeGreaterThanOrEqual(-1);
        expect(node.y).toBeGreaterThanOrEqual(-1);
        expect(node.x + node.w).toBeLessThanOrEqual(geometry.width + 1);
        expect(node.y + node.h).toBeLessThanOrEqual(geometry.height + 1);
      }
      const svg = smartArtSvg(graphic);
      expect(svg).toContain('<svg');
      expect(svg).toContain(graphic.items[0]!.text);
    }
  });

  test('normalisation repairs junk and level jumps', () => {
    const graphic = normalizeSmartArt({
      layoutId: 'nope',
      colourSchemeId: 'nope',
      styleId: 'nope',
      widthCm: 999,
      items: [
        { id: 'a', text: 'Root', level: 2 },
        { id: 'a', text: 'Child', level: 2 },
        { text: 'Deep', level: 9 },
      ],
    });
    expect(graphic.layoutId).toBe('vertical-list');
    expect(graphic.colourSchemeId).toBe('colourful');
    expect(graphic.styleId).toBe('polished');
    expect(graphic.widthCm).toBe(40);
    expect(graphic.items.map((i) => i.level)).toEqual([0, 1, 2]);
    expect(new Set(graphic.items.map((i) => i.id)).size).toBe(3);
    expect(normalizeSmartArt(null).items.length).toBeGreaterThan(0);
    expect(normalizeSmartArt({ items: [] }).items.length).toBeGreaterThan(0);
  });

  test('text pane operations: add/remove/move/promote/demote/edit', () => {
    let graphic = defaultSmartArt('org-chart');
    graphic = addSmartArtItem(graphic, 0, 'New manager');
    expect(graphic.items[1]!.text).toBe('New manager');
    graphic = setSmartArtItemText(graphic, 1, 'VP');
    expect(graphic.items[1]!.text).toBe('VP');
    graphic = setSmartArtItemLevel(graphic, 1, 0);
    expect(graphic.items[1]!.level).toBe(0);
    graphic = setSmartArtItemLevel(graphic, 0, 2);
    expect(graphic.items[0]!.level).toBe(0);
    const before = graphic.items.map((i) => i.text);
    graphic = moveSmartArtItem(graphic, 1, 1);
    expect(graphic.items.map((i) => i.text)).not.toEqual(before);
    graphic = moveSmartArtItem(graphic, 0, -1);
    expect(graphic.items[0]!.text).toBe(before[0]!);
    const count = graphic.items.length;
    graphic = removeSmartArtItem(graphic, 0);
    expect(graphic.items).toHaveLength(count - 1);
    const single = normalizeSmartArt({ items: [{ text: 'Only', level: 0 }] });
    expect(removeSmartArtItem(single, 0).items).toHaveLength(1);
  });

  test('change layout keeps items; reset restores samples; colours/styles render', () => {
    const graphic = setSmartArtItemText(defaultSmartArt('basic-process'), 0, 'Alpha <&>');
    const cycled = changeSmartArtLayout(graphic, 'basic-cycle');
    expect(cycled.items[0]!.text).toBe('Alpha <&>');
    expect(smartArtSvg(cycled)).toContain('Alpha &lt;&amp;&gt;');
    expect(resetSmartArt(cycled).items[0]!.text).toBe('Plan');
    for (const styleId of ['simple', 'polished', 'intense', 'outline'] as const) {
      expect(smartArtSvg({ ...graphic, styleId })).toContain('<svg');
    }
    expect(smartArtSvg({ ...graphic, colourSchemeId: 'greyscale', styleId: 'simple' })).toContain(
      '#404040',
    );
  });

  test('convert to text outline and to shapes', () => {
    const graphic = defaultSmartArt('org-chart');
    expect(smartArtToText(graphic)).toBe('Director\n\tManager\n\tManager\n\t\tTeam\n\t\tTeam');
    const shapes = smartArtToShapes(graphic);
    expect(shapes).toHaveLength(graphic.items.length);
    expect(shapes[0]!.text).toBe('Director');
    expect(shapes[0]!.widthCm).toBeGreaterThan(0);
    const picture = smartArtToShapes(defaultSmartArt('picture-list'));
    expect(picture).toHaveLength(3);
  });

  test('typst marker round-trip', () => {
    const graphic = setSmartArtItemText(defaultSmartArt('basic-pyramid'), 0, 'Vision');
    const doc = {
      type: 'doc',
      content: [{ type: 'documentSmartArt', attrs: { smartart: graphic } }],
    };
    const { source: typst, unsupported } = tiptapToTypst(doc as never);
    expect(unsupported).not.toContain('documentSmartArt');
    expect(typst).toContain('// dockflow-smartart:');
    const back = typstToTiptap(typst);
    const node = (back.doc.content ?? []).find((entry) => entry.type === 'documentSmartArt');
    expect(node).toBeDefined();
    const restored = normalizeSmartArt(node?.attrs?.smartart);
    expect(restored.layoutId).toBe('basic-pyramid');
    expect(restored.items.map((i) => i.text)).toEqual(graphic.items.map((i) => i.text));
  });
});
