import { describe, expect, test } from 'bun:test';
import {
  actToPalette,
  brushHud,
  clampCornerRadius,
  cloneOverlayPoint,
  composeLines,
  contrastRatio,
  DETAIL_CASES,
  DUOTONE_PRESETS,
  detailSummary,
  dotGain,
  duotoneColor,
  exposurePreview,
  hdrHistogram,
  hyphenationPoints,
  i18nCoverage,
  justifyLine,
  layerBoundsReport,
  operationLogHash,
  paletteToAct,
  parseAdoPreset,
  parseSvgPaste,
  profilePolicy,
  proofColor,
  searchDetailCases,
  serializeAdoPreset,
  shapeToCss,
  shapeToSvg,
  sortPalette,
  starPoints,
  symmetryTransforms,
  textOnPath,
  tileCachePlan,
} from '@dockflow/plugin-image/functions/image-detail';
import { verifyDetail } from '../../../packages/server/src/image-detail';

describe('image detail catalogue', () => {
  test('covers §41 groups with honest statuses', () => {
    expect(DETAIL_CASES.length).toBe(20);
    const summary = detailSummary();
    expect(summary.handled + summary.partial).toBe(20);
    expect(summary.groups.length).toBe(6);
    expect(searchDetailCases('colour table').some((c) => c.id === 'colour-table')).toBe(true);
    expect(searchDetailCases('mandala').some((c) => c.id === 'brush-hud-symmetry')).toBe(true);
  });
});

describe('type rules', () => {
  test('justification stays inside spacing limits', () => {
    const result = justifyLine(
      [40, 30, 50, 35],
      200,
      { min: 2, desired: 4, max: 12 },
      { min: -0.5, desired: 0, max: 1 },
      { min: 90, desired: 100, max: 110 },
    );
    expect(result.withinLimits).toBe(true);
    expect(Math.abs(result.achievedWidth - 200)).toBeLessThan(0.51);
  });

  test('paragraph composer never worse than single-line', () => {
    const widths = [30, 25, 40, 20, 35, 28, 45, 22, 30, 38, 26, 33];
    const greedy = composeLines(widths, 100, 4, 'single-line');
    const optimal = composeLines(widths, 100, 4, 'paragraph');
    expect(optimal.demerits).toBeLessThanOrEqual(greedy.demerits);
    expect(optimal.lines.flat()).toEqual(widths.map((_, i) => i));
  });

  test('hyphenation respects capitalised words and limits', () => {
    expect(hyphenationPoints('customization').length).toBeGreaterThan(0);
    expect(hyphenationPoints('Dockflow')).toEqual([]);
    expect(hyphenationPoints('Dockflow', { hyphenateCapitals: true }).length).toBeGreaterThan(0);
    for (const point of hyphenationPoints('customization')) {
      expect(point).toBeGreaterThanOrEqual(2);
      expect(point).toBeLessThanOrEqual('customization'.length - 2);
    }
  });

  test('text on path arc length, tangent and flip', () => {
    const placed = textOnPath(
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
      ],
      150,
    );
    expect(placed.point).toEqual({ x: 100, y: 50 });
    expect(placed.angleDeg).toBe(90);
    expect(
      textOnPath(
        [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
        ],
        5,
        { flip: true },
      ).angleDeg,
    ).toBe(180);
  });
});

describe('shape rules', () => {
  test('corner clamp, star geometry, SVG and CSS export', () => {
    expect(clampCornerRadius(99, 80, 40)).toBe(20);
    expect(starPoints(0, 0, 10, 0.5, 5)).toHaveLength(10);
    const shape = {
      kind: 'rounded-rect' as const,
      x: 0,
      y: 0,
      width: 80,
      height: 40,
      cornerRadius: 99,
      fill: '#3366cc',
    };
    expect(shapeToSvg(shape)).toContain('rx="20"');
    expect(shapeToCss(shape)).toContain('border-radius: 20px');
  });

  test('paste SVG parses shapes and flags pixel fallback', () => {
    const pasted = parseSvgPaste(
      '<svg><rect x="1" y="2" width="30" height="10"/><ellipse cx="10" cy="10" rx="5" ry="3"/><text>hi</text></svg>',
    );
    expect(pasted.shapes).toHaveLength(2);
    expect(pasted.placement).toBe('shape');
    expect(pasted.unsupported).toContain('text');
    expect(parseSvgPaste('<svg></svg>').placement).toBe('pixels');
  });
});

describe('colour rules', () => {
  test('.act round-trip with transparent index', () => {
    const palette = [
      { r: 255, g: 0, b: 0 },
      { r: 0, g: 255, b: 0 },
      { r: 0, g: 0, b: 255 },
    ];
    const back = actToPalette(paletteToAct(palette, 1));
    expect(back.palette).toEqual(palette);
    expect(back.transparentIndex).toBe(1);
    expect(() => actToPalette(new Uint8Array(10))).toThrow();
  });

  test('palette sorting modes', () => {
    const palette = [
      { r: 0, g: 0, b: 255, count: 5 },
      { r: 255, g: 0, b: 0, count: 50 },
      { r: 255, g: 255, b: 255, count: 1 },
    ];
    expect(sortPalette(palette, 'popularity')[0]!.r).toBe(255);
    expect(sortPalette(palette, 'luminance')[0]!.g).toBe(255);
    expect(sortPalette(palette, 'hue')[0]).toEqual(palette[1]!);
  });

  test('duotone presets, .ado round-trip and dot gain', () => {
    const parsed = parseAdoPreset(serializeAdoPreset('Warm', DUOTONE_PRESETS.duotone!));
    expect(parsed.inks).toHaveLength(2);
    const paper = duotoneColor(DUOTONE_PRESETS.duotone!, 0);
    const solid = duotoneColor(DUOTONE_PRESETS.duotone!, 1);
    expect(paper.r).toBeGreaterThan(solid.r);
    expect(dotGain(0.5, 20)).toBeGreaterThan(0.5);
    expect(dotGain(0, 20)).toBe(0);
    expect(dotGain(1, 20)).toBe(1);
  });

  test('HDR histogram and exposure handle out-of-range floats', () => {
    const hist = hdrHistogram([-1, 0, 0.5, 1, 8]);
    expect(hist.negative).toBe(1);
    expect(hist.overRange).toBe(1);
    expect(hist.bins.reduce((a, b) => a + b, 0)).toBe(5);
    expect(exposurePreview(-0.5, 3)).toBe(0);
    expect(exposurePreview(Number.POSITIVE_INFINITY, 0)).toBe(255);
    expect(exposurePreview(0.25, 2)).toBe(255);
  });

  test('proof presets simulate colour blindness and legacy gamma', () => {
    const red = proofColor({ r: 220, g: 30, b: 30 }, 'protanopia');
    const green = proofColor({ r: 30, g: 200, b: 30 }, 'protanopia');
    expect(Math.abs(red.r - green.r)).toBeLessThan(190);
    const grey = proofColor({ r: 128, g: 128, b: 128 }, 'achromatopsia');
    expect(grey.r).toBe(grey.g);
    expect(proofColor({ r: 128, g: 128, b: 128 }, 'legacy-macintosh-rgb').r).toBeGreaterThan(128);
    expect(proofColor({ r: 10, g: 20, b: 30 }, 'internet-srgb')).toEqual({ r: 10, g: 20, b: 30 });
  });

  test('profile policy per mode with remembered exceptions', () => {
    const rules = { rgb: 'convert', cmyk: 'preserve', gray: 'ask' } as const;
    expect(profilePolicy('rgb', null, 'sRGB', rules).action).toBe('assign');
    expect(profilePolicy('rgb', 'sRGB', 'sRGB', rules).action).toBe('preserve');
    expect(profilePolicy('cmyk', 'FOGRA39', 'US Web Coated', rules).action).toBe('preserve');
    expect(
      profilePolicy('rgb', 'Adobe RGB', 'sRGB', rules, { 'Adobe RGB': 'preserve' }).action,
    ).toBe('preserve');
  });
});

describe('layer, painting and collaboration rules', () => {
  test('off-canvas layers, reveal all and trim', () => {
    const report = layerBoundsReport({ width: 100, height: 80 }, [
      { name: 'A', bounds: { x: 10, y: 10, width: 50, height: 40 } },
      { name: 'B', bounds: { x: 140, y: 0, width: 30, height: 30 } },
      { name: 'Empty', bounds: null },
    ]);
    expect(report.layers[1]!.offCanvas).toBe(true);
    expect(report.layers[2]!.offCanvas).toBe(true);
    expect(report.revealAll.width).toBe(170);
    expect(report.trimToContent!.width).toBe(160);
  });

  test('brush HUD, mandala symmetry and clone overlay', () => {
    expect(brushHud({ size: 40, hardness: 80 }, { dx: 25, dy: 30 }).size).toBe(65);
    const mandala = symmetryTransforms({ x: 50, y: 50 }, 6, true);
    expect(mandala).toHaveLength(12);
    const point = mandala[3]!.apply({ x: 90, y: 50 });
    expect(Math.hypot(point.x - 50, point.y - 50)).toBeCloseTo(40, 5);
    const clone = cloneOverlayPoint(
      { x: 10, y: 0 },
      { scale: 2, rotationDeg: 90, flipX: false, flipY: false, offset: { x: 5, y: 5 } },
    );
    expect(clone.x).toBeCloseTo(5, 5);
    expect(clone.y).toBeCloseTo(25, 5);
  });

  test('i18n coverage and contrast', () => {
    const coverage = i18nCoverage({ en: ['a', 'b'], cs: ['a'], sk: ['a', 'b'] });
    expect(coverage.cs!.missing).toEqual(['b']);
    expect(coverage.sk!.coveragePct).toBe(100);
    expect(contrastRatio({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 })).toBeCloseTo(21, 0);
  });
});

describe('performance rules', () => {
  test('replay hash deterministic and order-sensitive', () => {
    const log = [{ action: 'brush', params: { size: 20 } }, { action: 'blur' }];
    expect(operationLogHash(log)).toBe(operationLogHash([...log]));
    expect(operationLogHash(log)).not.toBe(operationLogHash([...log].reverse()));
  });

  test('tile eviction respects ceiling and refuses oversize', () => {
    const plan = tileCachePlan(
      [
        { id: 'old', bytes: 600, lastUsed: 1 },
        { id: 'new', bytes: 300, lastUsed: 9 },
      ],
      1000,
      400,
    );
    expect(plan.evict).toEqual(['old']);
    expect(plan.fits).toBe(true);
    expect(tileCachePlan([], 1000, 2000).fits).toBe(false);
  });
});

describe('server verification probes', () => {
  test('every §41 case probe passes', async () => {
    const verified = await verifyDetail();
    expect(verified.total).toBe(20);
    expect(verified.passed).toBe(verified.total);
  });
});
