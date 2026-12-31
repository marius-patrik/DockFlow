import { describe, expect, test } from 'bun:test';
import {
  applyCapsMode,
  booleanCoverage,
  characterMetrics,
  clampJustification,
  dashSegments,
  frameFit,
  hyphenationPoints,
  paragraphLayout,
  polygonArea,
  resizeLiveShape,
  searchTypeShapeCases,
  shapeCss,
  shapeOutline,
  shapeSvg,
  typeOnPath,
  typeShapeSummary,
  warpTextPoint,
  wrapMeasured,
} from '@dockflow/plugin-image/functions/image-typeshape';

describe('image type & shape verification (§48)', () => {
  test('catalogue search folds diacritics', () => {
    expect(typeShapeSummary().total).toBe(12);
    expect(searchTypeShapeCases('warp').length).toBeGreaterThan(0);
    expect(searchTypeShapeCases('zzz-no-match')).toEqual([]);
  });

  test('wrap point vs paragraph + overflow', () => {
    const words = [
      { text: 'one', width: 30 },
      { text: 'two', width: 30 },
      { text: 'three', width: 50 },
    ];
    const point = wrapMeasured(words, { boxWidth: 0, spaceWidth: 10 });
    expect(point.lineWidths[0]).toBe(130);
    const para = wrapMeasured(words, {
      boxWidth: 80,
      spaceWidth: 10,
      boxHeight: 20,
      lineHeightPx: 20,
    });
    expect(para.lines).toEqual(['one two']);
    expect(para.overflow).toBe('three');
  });

  test('character metrics + caps', () => {
    const m = characterMetrics({
      measuredWidth: 100,
      glyphCount: 5,
      fontSize: 20,
      tracking: 2,
      baselineShift: 3,
      topY: 10,
    });
    expect(m.advance).toBe(108);
    expect(m.baselineY).toBe(27);
    expect(applyCapsMode('hello world', 'title')).toBe('Hello World');
    expect(applyCapsMode('Hello', 'all')).toBe('HELLO');
  });

  test('paragraph justify + indents', () => {
    const lines = paragraphLayout({
      lineWidths: [60, 40],
      wordCounts: [3, 2],
      boxX: 10,
      boxY: 0,
      boxWidth: 100,
      align: 'justify',
      firstLineIndent: 20,
      lineHeightPx: 20,
    });
    expect(lines[0]!.x).toBe(30);
    expect(lines[0]!.extraWordSpacing).toBe(10);
    expect(lines[1]!.extraWordSpacing).toBe(0);
  });

  test('hyphenation + justification clamps', () => {
    expect(hyphenationPoints('hyphenation').length).toBeGreaterThan(0);
    expect(clampJustification({ word: 200, letter: 9, glyph: 90 })).toEqual({
      word: 133,
      letter: 3,
      glyph: 97,
    });
  });

  test('type on path placement + flip', () => {
    const path = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ];
    const placed = typeOnPath('AB', [20, 20], path, { baselineShift: 5 });
    expect(placed[0]!.x).toBe(10);
    expect(placed[0]!.y).toBe(-5);
    const flipped = typeOnPath('AB', [20, 20], path, { flip: true });
    expect(flipped[0]!.x).toBe(90);
  });

  test('warp text identity + bend direction', () => {
    expect(warpTextPoint('arc', 0.3, 0.7, 0)).toEqual({ u: 0.3, v: 0.7 });
    expect(warpTextPoint('arch', 0.5, 0.5, 1).v).toBeLessThan(0.5);
    expect(warpTextPoint('rise', 1, 0.5, 1).v).toBe(0);
  });

  test('shape outlines + area', () => {
    expect(polygonArea(shapeOutline({ shape: 'rect', x: 0, y: 0, width: 40, height: 30 }))).toBe(
      1200,
    );
    expect(
      shapeOutline({ shape: 'star', x: 0, y: 0, width: 100, height: 100, points: 5 }).length,
    ).toBe(10);
    expect(shapeOutline({ shape: 'ellipse', x: 0, y: 0, width: 100, height: 50 }).length).toBe(64);
  });

  test('boolean coverage exact counts', () => {
    const a = shapeOutline({ shape: 'rect', x: 0, y: 0, width: 40, height: 40 });
    const b = shapeOutline({ shape: 'rect', x: 20, y: 20, width: 40, height: 40 });
    expect(booleanCoverage(a, b, 'combine')).toBe(2800);
    expect(booleanCoverage(a, b, 'intersect')).toBe(400);
    expect(booleanCoverage(a, b, 'subtract')).toBe(1200);
    expect(booleanCoverage(a, b, 'exclude')).toBe(2400);
  });

  test('live resize, dash, frame fit', () => {
    const resized = resizeLiveShape(
      { shape: 'rounded-rect', x: 0, y: 0, width: 100, height: 100, radius: 20 },
      { width: 50, height: 200 },
      { linkRadii: true },
    );
    expect(resized.radii[0]).toBe(10);
    const total = dashSegments(100, [10, 10], 5).reduce((s, seg) => s + seg.end - seg.start, 0);
    expect(total).toBe(50);
    const cover = frameFit(
      { width: 200, height: 100 },
      { x: 0, y: 0, width: 100, height: 100 },
      'cover',
    );
    expect(cover.crop).toEqual({ x: 50, y: 0, width: 100, height: 100 });
  });

  test('copy svg/css', () => {
    const spec = { shape: 'rounded-rect' as const, x: 0, y: 0, width: 120, height: 80, radius: 16 };
    expect(shapeSvg(spec, { fill: '#000' })).toContain('viewBox="0 0 120 80"');
    expect(shapeCss(spec, { fill: '#000' })).toContain('border-radius: 16px');
    expect(shapeCss({ ...spec, shape: 'ellipse' as const }, { fill: '#000' })).toContain(
      'border-radius: 50%',
    );
  });
});
