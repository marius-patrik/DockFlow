import { describe, expect, test } from 'bun:test';
import { applyShapeStyle } from '../../../packages/client/src/lib/document/apply-shape-style';
import { changeShape } from '../../../packages/client/src/lib/document/change-shape';
import { defaultDocumentIcon } from '../../../packages/client/src/lib/document/default-document-icon';
import { defaultDocumentShape } from '../../../packages/client/src/lib/document/default-document-shape';
import { normalizeDocumentShape } from '../../../packages/client/src/lib/document/normalize-document-shape';
import { searchIcons } from '../../../packages/client/src/lib/document/search-icons';
import { shapeBoxStyle } from '../../../packages/client/src/lib/document/shape-box-style';
import { shapeSvg } from '../../../packages/client/src/lib/document/shape-svg';
import {
  ICON_CATALOGUE,
  SHAPE_CATALOGUE,
  SHAPE_CATEGORIES,
} from '../../../packages/client/src/lib/document/shapes';

describe('document shapes engine', () => {
  test('catalogue covers every Word category with unique ids', () => {
    const ids = SHAPE_CATALOGUE.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const category of SHAPE_CATEGORIES) {
      expect(
        SHAPE_CATALOGUE.filter((entry) => entry.category === category).length,
      ).toBeGreaterThanOrEqual(2);
    }
    expect(ids).toContain('flow-decision');
    expect(ids).toContain('callout-cloud');
    expect(ids).toContain('not-equal');
  });

  test('normalisation repairs junk and clamps geometry', () => {
    const shape = normalizeDocumentShape({
      kind: 'shape',
      shapeId: 'nope',
      widthCm: 999,
      heightCm: -2,
      rotation: 450,
      fill: 'red',
      outlineDash: 'wavy',
      text: 'x'.repeat(5000),
    });
    expect(shape.shapeId).toBe('rectangle');
    expect(shape.widthCm).toBe(40);
    expect(shape.heightCm).toBe(0.3);
    expect(shape.rotation).toBe(90);
    expect(shape.fill).toBe('#4472c4');
    expect(shape.outlineDash).toBe('solid');
    expect(shape.text.length).toBe(2000);
    expect(normalizeDocumentShape(null).shapeId).toBe('rounded-rectangle');
    expect(normalizeDocumentShape({ kind: 'icon', shapeId: 'nope' }).shapeId).toBe('check');
  });

  test('lines default to no fill and arrows get arrowheads', () => {
    expect(defaultDocumentShape('line').fillKind).toBe('none');
    expect(defaultDocumentShape('arrow').arrowEnd).toBe(true);
    expect(defaultDocumentShape('double-arrow').arrowStart).toBe(true);
    expect(shapeSvg(defaultDocumentShape('arrow'))).toContain('marker-end');
  });

  test('svg renders fill, gradient, dash, effect and escaped text', () => {
    const svg = shapeSvg({
      ...defaultDocumentShape('star'),
      text: '<b>Hi</b> & bye',
      fillKind: 'gradient',
      outlineDash: 'dash-dot',
      effect: 'shadow',
    });
    expect(svg).toContain('linearGradient');
    expect(svg).toContain('stroke-dasharray');
    expect(svg).toContain('feDropShadow');
    expect(svg).toContain('&lt;b&gt;Hi&lt;/b&gt; &amp; bye');
  });

  test('vertical text, reflection and box style transforms', () => {
    const shape = {
      ...defaultDocumentShape('oval'),
      text: 'Side',
      textDirection: 'vertical' as const,
      effect: 'reflection' as const,
      rotation: 30,
      flipH: true,
    };
    expect(shapeSvg(shape)).toContain('rotate(90 50 50)');
    expect(shapeSvg(shape)).toContain('<use');
    expect(shapeBoxStyle(shape)).toContain('rotate(30deg) scaleX(-1)');
    expect(shapeBoxStyle(shape)).toContain('width:6cm');
  });

  test('styles apply and change-shape keeps text and format', () => {
    const styled = applyShapeStyle({ ...defaultDocumentShape('diamond'), text: 'Decide' }, 'warm');
    expect(styled.fill).toBe('#ed7d31');
    expect(styled.styleId).toBe('warm');
    const changed = changeShape(styled, 'flow-decision');
    expect(changed.shapeId).toBe('flow-decision');
    expect(changed.text).toBe('Decide');
    expect(changed.fill).toBe('#ed7d31');
    expect(applyShapeStyle(styled, 'nope').styleId).toBe('');
  });

  test('icons search with diacritics folding and recolour', () => {
    const iconCatalogueIds = ICON_CATALOGUE.map((entry) => entry.id);
    expect(new Set(iconCatalogueIds).size).toBe(iconCatalogueIds.length);
    expect([...iconCatalogueIds].sort()).toEqual([
      'bell',
      'book',
      'briefcase',
      'calendar',
      'camera',
      'check',
      'clock',
      'download',
      'file',
      'folder',
      'globe',
      'heart',
      'home',
      'info',
      'lock',
      'mail',
      'map-pin',
      'message',
      'music',
      'phone',
      'search',
      'settings',
      'shield',
      'star',
      'thumbs-up',
      'upload',
      'user',
      'users',
      'video',
      'warning',
      'zap',
    ]);
    expect(searchIcons('hviezda').map((entry) => entry.id)).toContain('star');
    expect(searchIcons('HĽADAŤ').map((entry) => entry.id)).toContain('search');
    expect(searchIcons('').length).toBe(ICON_CATALOGUE.length);
    const icon = { ...defaultDocumentIcon('heart'), outline: '#c00000' };
    expect(shapeSvg(icon)).toContain('stroke="#c00000"');
    expect(shapeSvg(icon)).toContain('viewBox="0 0 24 24"');
    // Convert to shape: geometry becomes an editable shape, colour kept.
    const converted = changeShape(icon, 'heart');
    expect(converted.kind).toBe('shape');
    expect(converted.outline).toBe('#c00000');
  });
});

describe('document shapes typst round-trip', () => {
  test('shape and icon survive serialize/parse', async () => {
    const { tiptapToTypst, typstToTiptap } = await import(
      '../../../packages/server/src/tiptap-typst'
    );
    const shape = { ...defaultDocumentShape('flow-decision'), text: 'Approved?' };
    const icon = defaultDocumentIcon('calendar');
    const doc = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Before' }] },
        { type: 'documentShape', attrs: { shape } },
        { type: 'documentShape', attrs: { shape: icon } },
      ],
    };
    const { source: typst, unsupported } = tiptapToTypst(doc as never);
    expect(unsupported).toEqual([]);
    expect(typst).toContain('// dockflow-shape:');
    expect(typst).toContain('#box(');
    const back = typstToTiptap(typst);
    const shapes = (back.doc.content ?? []).filter((node) => node.type === 'documentShape');
    expect(shapes.length).toBe(2);
    expect((shapes[0]?.attrs?.shape as typeof shape | undefined)?.text).toBe('Approved?');
    expect((shapes[1]?.attrs?.shape as typeof icon | undefined)?.kind).toBe('icon');
    expect((shapes[1]?.attrs?.shape as typeof icon | undefined)?.shapeId).toBe('calendar');
  });
});
