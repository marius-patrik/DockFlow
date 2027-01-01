import { describe, expect, test } from 'bun:test';
import { alignShapes } from '../../../packages/client/src/lib/align-shapes';
import { distributeShapes } from '../../../packages/client/src/lib/distribute-shapes';
import { fillCss } from '../../../packages/client/src/lib/fill-css';
import { groupMemberIds } from '../../../packages/client/src/lib/group-member-ids';
import { groupShapes } from '../../../packages/client/src/lib/group-shapes';
import { makeGalleryShape } from '../../../packages/client/src/lib/make-gallery-shape';
import { moveShapeInZOrder } from '../../../packages/client/src/lib/move-shape-in-z-order';
import { pushRecentShape } from '../../../packages/client/src/lib/push-recent-shape';
import { quickStylePatch } from '../../../packages/client/src/lib/quick-style-patch';
import { rotateShapes } from '../../../packages/client/src/lib/rotate-shapes';
import { searchShapeGallery } from '../../../packages/client/src/lib/search-shape-gallery';
import { selectionPaneRows } from '../../../packages/client/src/lib/selection-pane-rows';
import { shapeEffectCss } from '../../../packages/client/src/lib/shape-effect-css';
import { ungroupShapes } from '../../../packages/client/src/lib/ungroup-shapes';
import {
  STANDARD_FILL_SWATCHES,
  themeFillSwatches,
} from '../../../plugins/slide/functions/fill-swatches';
import { DESIGN_THEMES } from '../../../plugins/slide/functions/slide-design';
import {
  QUICK_STYLES,
  SHAPE_CATEGORIES,
  SHAPE_GALLERY,
} from '../../../plugins/slide/functions/slide-drawing';
import { makeSlideShape, slideDeckSchema } from '../../../plugins/slide/functions/slide-model';

const theme = slideDeckSchema.parse({ slides: [{ id: 's1', shapes: [] }] }).theme;
const shape = (partial: Parameters<typeof makeSlideShape>[0]) =>
  makeSlideShape({ kind: 'rect', w: 2, h: 1, ...partial });

describe('slide drawing (slice 8)', () => {
  test('gallery covers every PowerPoint category with unique presets', () => {
    for (const category of SHAPE_CATEGORIES) {
      expect(SHAPE_GALLERY.some((s) => s.category === category.id)).toBe(true);
    }
    expect(new Set(SHAPE_GALLERY.map((s) => s.preset)).size).toBe(SHAPE_GALLERY.length);
    const shapeGalleryIds = SHAPE_GALLERY.map((entry) => entry.preset);
    expect(new Set(shapeGalleryIds).size).toBe(shapeGalleryIds.length);
    expect([...shapeGalleryIds].sort()).toEqual([
      'accentBorderCallout1',
      'accentCallout1',
      'arc',
      'bentArrow',
      'bentConnector3',
      'bevel',
      'blockArc',
      'borderCallout1',
      'borderCallout2',
      'borderCallout3',
      'can',
      'chevron',
      'chord',
      'circularArrow',
      'cloud',
      'cloudCallout',
      'corner',
      'cube',
      'curvedConnector3',
      'decagon',
      'diagStripe',
      'diamond',
      'dodecagon',
      'donut',
      'doubleWave',
      'downArrow',
      'ellipse',
      'ellipseRibbon',
      'flowChartAlternateProcess',
      'flowChartCollate',
      'flowChartConnector',
      'flowChartDecision',
      'flowChartDelay',
      'flowChartDisplay',
      'flowChartDocument',
      'flowChartExtract',
      'flowChartInputOutput',
      'flowChartInternalStorage',
      'flowChartMagneticDisk',
      'flowChartMagneticDrum',
      'flowChartMagneticTape',
      'flowChartManualInput',
      'flowChartManualOperation',
      'flowChartMerge',
      'flowChartMultidocument',
      'flowChartOffpageConnector',
      'flowChartOnlineStorage',
      'flowChartOr',
      'flowChartPredefinedProcess',
      'flowChartPreparation',
      'flowChartProcess',
      'flowChartPunchedCard',
      'flowChartPunchedTape',
      'flowChartSort',
      'flowChartSummingJunction',
      'flowChartTerminator',
      'foldedCorner',
      'frame',
      'halfFrame',
      'heart',
      'heptagon',
      'hexagon',
      'homePlate',
      'horizontalScroll',
      'irregularSeal1',
      'irregularSeal2',
      'leftArrow',
      'leftRightArrow',
      'leftRightUpArrow',
      'lightningBolt',
      'line',
      'mathDivide',
      'mathEqual',
      'mathMinus',
      'mathMultiply',
      'mathNotEqual',
      'mathPlus',
      'moon',
      'noSmoking',
      'notchedRightArrow',
      'octagon',
      'parallelogram',
      'pentagon',
      'pie',
      'plaque',
      'plus',
      'quadArrow',
      'rect',
      'ribbon',
      'ribbon2',
      'rightArrow',
      'rightArrowCallout',
      'round1Rect',
      'round2DiagRect',
      'round2SameRect',
      'roundRect',
      'rtTriangle',
      'smileyFace',
      'snip1Rect',
      'snip2DiagRect',
      'snip2SameRect',
      'snipRoundRect',
      'star12',
      'star16',
      'star24',
      'star32',
      'star4',
      'star5',
      'star6',
      'star7',
      'star8',
      'straightConnector1',
      'stripedRightArrow',
      'sun',
      'teardrop',
      'trapezoid',
      'triangle',
      'uTurnArrow',
      'upArrow',
      'upDownArrow',
      'verticalScroll',
      'wave',
      'wedgeEllipseCallout',
      'wedgeRectCallout',
      'wedgeRoundRectCallout',
    ]);
    expect(searchShapeGallery('arrow').map((s) => s.preset)).toEqual([
      'straightConnector1',
      'rightArrow',
      'leftArrow',
      'upArrow',
      'downArrow',
      'leftRightArrow',
      'upDownArrow',
      'quadArrow',
      'bentArrow',
      'uTurnArrow',
      'circularArrow',
      'stripedRightArrow',
      'notchedRightArrow',
      'homePlate',
      'chevron',
      'rightArrowCallout',
      'leftRightUpArrow',
    ]);
    expect(searchShapeGallery('flowchart decision')[0]?.preset).toBe('flowChartDecision');
    expect(searchShapeGallery('no-such-shape-xyz')).toEqual([]);
  });

  test('recent shapes dedupe, cap, most recent first', () => {
    expect(pushRecentShape(['rect', 'ellipse'], 'rect')).toEqual(['rect', 'ellipse']);
    expect(pushRecentShape(['a', 'b', 'c'], 'd', 3)).toEqual(['d', 'a', 'b']);
  });

  test('gallery shape carries geometry, theme fill, line arrow', () => {
    const chevron = makeGalleryShape('chevron', theme);
    expect(chevron.geometry).toBe('chevron');
    expect(chevron.fill).toBe(theme.accent);
    expect(chevron.name).toBe('Chevron');
    const connector = makeGalleryShape('straightConnector1', theme);
    expect(connector.kind).toBe('line');
    expect(connector.arrowEnd).toBe('arrow');
    expect(makeGalleryShape('bogus-preset', theme).geometry).toBe('bogus-preset');
  });

  test('quick styles are theme-derived and reset effects', () => {
    expect(QUICK_STYLES.length).toBe(12);
    const outline = quickStylePatch('accent-outline', theme);
    expect(outline.fillType).toBe('none');
    expect(outline.lineColor).toBe(theme.accent);
    const gradient = quickStylePatch('gradient', theme);
    expect(gradient.fillType).toBe('gradient');
    expect(gradient.gradientFrom).not.toBe(gradient.gradientTo);
    const intense = quickStylePatch('intense', theme);
    expect(intense.shapeShadow).toBe(true);
    expect(intense.shapeBevel).toBe(true);
    expect(quickStylePatch('accent-filled', theme).shapeShadow).toBe(false);
  });

  test('fill css: gradient, picture, texture, none', () => {
    expect(fillCss(shape({ fillType: 'none' })).background).toBe('transparent');
    expect(
      fillCss(
        shape({
          fillType: 'gradient',
          gradientFrom: '#111111',
          gradientTo: '#eeeeee',
          gradientAngle: 45,
        }),
      ).background,
    ).toContain('linear-gradient(45deg, #111111, #eeeeee)');
    expect(
      fillCss(shape({ fillType: 'picture', fillImageDataUrl: 'data:image/png;base64,x' }))
        .background,
    ).toContain('data:image/png');
    expect(
      fillCss(shape({ fillType: 'texture', texture: 'dots', fill: '#123456' })).background,
    ).toContain('#123456');
    expect(shapeEffectCss(shape({ shapeShadow: true })).filter).toContain('drop-shadow');
    expect(shapeEffectCss(shape({ shapeBevel: true })).boxShadow).toContain('inset');
  });

  test('align to slide and to selection; distribute equal gaps', () => {
    const a = shape({ id: 'a', x: 1, y: 1 });
    const b = shape({ id: 'b', x: 5, y: 3 });
    const c = shape({ id: 'c', x: 9, y: 2 });
    const deck = { widthIn: 13.333, heightIn: 7.5 };
    const left = alignShapes([a, b], ['a', 'b'], 'left', 'selection', deck);
    expect(left.map((s) => s.x)).toEqual([1, 1]);
    const slideRight = alignShapes([a], ['a'], 'right', 'slide', deck);
    expect(slideRight[0]!.x).toBeCloseTo(11.333);
    const middle = alignShapes([a, b], ['a', 'b'], 'middle', 'selection', deck);
    expect(middle[0]!.y).toBe(middle[1]!.y);
    const spread = distributeShapes(
      [a, shape({ id: 'b', x: 4, y: 3 }), c],
      ['a', 'b', 'c'],
      'horizontal',
    );
    // a at 1 (w2), c ends at 11; total width 6, gaps (10-6)/2 = 2 → b at 5.
    expect(spread[1]!.x).toBe(5);
    expect(distributeShapes([a, b], ['a', 'b'], 'horizontal')).toEqual([a, b]);
  });

  test('rotate/flip and group/ungroup/members', () => {
    const a = shape({ id: 'a', rotation: 30 });
    const b = shape({ id: 'b' });
    expect(rotateShapes([a], ['a'], 'right90')[0]!.rotation).toBe(120);
    expect(rotateShapes([a], ['a'], 'left90')[0]!.rotation).toBe(300);
    expect(rotateShapes([a], ['a'], 'flipH')[0]!.flipH).toBe(true);
    const grouped = groupShapes([a, b], ['a', 'b']);
    expect(grouped.groupId).not.toBe('');
    expect(groupMemberIds(grouped.shapes, 'a').sort()).toEqual(['a', 'b']);
    const ungrouped = ungroupShapes(grouped.shapes, ['a']);
    expect(ungrouped.every((s) => s.groupId === '')).toBe(true);
    expect(groupShapes([a], ['a']).groupId).toBe('');
  });

  test('selection pane rows top-first; z-order move bounds', () => {
    const a = shape({ id: 'a', name: 'Back' });
    const b = shape({ id: 'b', name: 'Front', hidden: true });
    expect(selectionPaneRows([a, b]).map((r) => r.id)).toEqual(['b', 'a']);
    expect(moveShapeInZOrder([a, b], 'a', 'up').map((s) => s.id)).toEqual(['b', 'a']);
    expect(moveShapeInZOrder([a, b], 'b', 'up').map((s) => s.id)).toEqual(['a', 'b']);
    expect(moveShapeInZOrder([a, b], 'a', 'down').map((s) => s.id)).toEqual(['a', 'b']);
  });

  test('old decks parse with drawing defaults', () => {
    const parsed = slideDeckSchema.parse({
      slides: [{ id: 's1', shapes: [{ id: 'x', kind: 'rect', x: 0, y: 0, w: 1, h: 1 }] }],
    });
    const s = parsed.slides[0]!.shapes[0]!;
    expect(s.geometry).toBe('');
    expect(s.fillType).toBe('solid');
    expect(s.arrowEnd).toBe('none');
    expect(s.groupId).toBe('');
  });

  test('fill swatches keep duplicate colours under unique slot keys', () => {
    // Smoke blockers: Forest accent #16a34a and Ocean accent #0891b2 repeat
    // fixed palette entries; Mono accent and text are both #000000. Those
    // are distinct slots, so every swatch stays and slots are the keys.
    const duplicateByTheme = [
      ['Forest', '#16a34a'],
      ['Mono', '#000000'],
      ['Ocean', '#0891b2'],
    ] as const;
    for (const [name, duplicate] of duplicateByTheme) {
      const theme = DESIGN_THEMES.find((candidate) => candidate.name === name);
      if (!theme) throw new Error(`missing design theme ${name}`);
      const swatches = themeFillSwatches(theme);
      expect(swatches.map((swatch) => swatch.slot)).toEqual([
        'accent',
        'text',
        'background',
        'green',
        'amber',
        'red',
        'purple',
        'cyan',
      ]);
      expect(swatches.filter((swatch) => swatch.color === duplicate)).toHaveLength(2);
    }
    for (const theme of DESIGN_THEMES) {
      const slots = themeFillSwatches(theme).map((swatch) => swatch.slot);
      expect(new Set(slots).size).toBe(slots.length);
    }
    expect(STANDARD_FILL_SWATCHES).toHaveLength(15);
    const standardSlots = STANDARD_FILL_SWATCHES.map((swatch) => swatch.slot);
    expect(new Set(standardSlots).size).toBe(standardSlots.length);
    expect(STANDARD_FILL_SWATCHES[0]).toEqual({ slot: 'black', color: '#000000' });
    expect(STANDARD_FILL_SWATCHES[14]).toEqual({ slot: 'purple', color: '#7030a0' });
  });
});
