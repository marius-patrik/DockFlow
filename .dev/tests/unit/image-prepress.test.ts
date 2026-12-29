import { describe, expect, test } from 'bun:test';
import {
  analyzeInk,
  CLASSIC_SCREENS,
  halftoneThreshold,
  marksGeometry,
  overprintRgb,
  PREPRESS_CASES,
  rgbToCmykInk,
  richBlackReport,
  screenReport,
  searchPrepressCases,
  spotPlateName,
  totalInkPct,
  trapPlan,
  validatePressPdf,
} from '../../../packages/client/src/lib/image-prepress';
import { verifyPrepress } from '../../../packages/server/src/image-prepress';

describe('image prepress catalogue', () => {
  test('covers §40 with search', () => {
    expect(PREPRESS_CASES.length).toBe(11);
    expect(searchPrepressCases('halftone').map((c) => c.id)).toContain('halftone-screen');
    expect(searchPrepressCases('pdf/x').length).toBeGreaterThan(0);
    expect(searchPrepressCases('nonexistent-xyz')).toEqual([]);
  });
});

describe('ink maths', () => {
  test('cmyk conversion honours ink limit', () => {
    const black = rgbToCmykInk(0, 0, 0, 0.5, 3);
    expect(totalInkPct(black)).toBeLessThanOrEqual(300);
    expect(rgbToCmykInk(255, 255, 255)).toEqual([0, 0, 0, 0]);
    expect(rgbToCmykInk(255, 0, 0)[0]).toBe(0);
  });

  test('rich black recipes flag registration over limit', () => {
    const report = richBlackReport(300);
    expect(report.find((r) => r.id === 'registration')!.totalInkPct).toBe(400);
    expect(report.find((r) => r.id === 'registration')!.overLimit).toBe(true);
    expect(report.find((r) => r.id === 'rich')!.overLimit).toBe(false);
  });

  test('ink analysis coverage and rich-black share', () => {
    const stats = analyzeInk(
      [
        [0.6, 0.4, 0.4, 1],
        [0, 0, 0, 0],
      ],
      300,
    );
    expect(stats.coveragePct[3]).toBe(50);
    expect(stats.maxInkPct).toBe(240);
    expect(stats.richBlackPct).toBe(50);
  });

  test('overprint is darker than knockout', () => {
    const inks: [number, number, number, number][] = [
      [0, 1, 1, 0],
      [1, 0, 0, 0.5],
    ];
    const over = overprintRgb(inks, 'overprint');
    const knock = overprintRgb(inks, 'knockout');
    expect(over[0] + over[1] + over[2]).toBeLessThan(knock[0] + knock[1] + knock[2]);
  });
});

describe('trap and halftone', () => {
  test('lighter colour spreads into darker', () => {
    const plan = trapPlan([0, 0.2, 0.2, 0], [0, 0, 0, 1], 0.25, 300);
    expect(plan.direction).toBe('a-spreads');
    expect(plan.widthPx).toBe(1);
    expect(trapPlan([0, 0, 0, 0.5], [0, 0, 0, 0.5], 0.25).direction).toBe('none');
  });

  test('classic screens clean, close angles warn moiré', () => {
    expect(screenReport(CLASSIC_SCREENS).warnings).toEqual([]);
    expect(screenReport(CLASSIC_SCREENS).screens[3]!.greyLevels).toBe(256);
    const moire = screenReport([
      { channel: 'cyan', frequencyLpi: 150, angleDeg: 15, shape: 'round' },
      { channel: 'magenta', frequencyLpi: 150, angleDeg: 20, shape: 'round' },
    ]);
    expect(moire.warnings.length).toBe(1);
  });

  test('halftone threshold tracks tone for every shape', () => {
    for (const shape of ['round', 'diamond', 'square', 'ellipse', 'line'] as const) {
      let inked = 0;
      const n = 200;
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) if (0.5 > halftoneThreshold(x, y, 16, 45, shape)) inked++;
      const coverage = inked / (n * n);
      expect(coverage).toBeGreaterThan(0.3);
      expect(coverage).toBeLessThan(0.75);
    }
  });
});

describe('marks, spot names, validation', () => {
  test('marks sit outside trim', () => {
    const geometry = marksGeometry({ x: 42, y: 42, width: 200, height: 140 });
    expect(geometry.segments.length).toBe(16);
    expect(geometry.colorBars.length).toBe(8);
    for (const seg of geometry.segments.filter((s) => s.kind === 'crop'))
      expect(seg.x1 < 42 || seg.x1 > 242 || seg.y1 < 42 || seg.y1 > 182).toBe(true);
  });

  test('spot names sanitise', () => {
    expect(spotPlateName('Brand (Orange) / 50%')).toBe('Brand Orange 50');
    expect(spotPlateName('///')).toBe('Spot');
  });

  test('validator pass/warn/fail', () => {
    const rules = validatePressPdf({
      version: '1.7',
      pdfxVersion: 'PDF/X-4',
      outputIntent: 'FOGRA39',
      embeddedProfile: false,
      trimBox: true,
      bleedBox: true,
      marks: true,
      spotPlates: ['Brand Orange'],
      effectivePpi: 300,
      liveFonts: false,
      transparency: false,
    });
    expect(rules.filter((r) => r.status === 'fail')).toEqual([]);
    expect(rules.find((r) => r.id === 'embedded-profile')!.status).toBe('warn');
    const bad = validatePressPdf({
      version: '1.4',
      pdfxVersion: null,
      outputIntent: null,
      embeddedProfile: false,
      trimBox: false,
      bleedBox: false,
      marks: false,
      spotPlates: [],
      effectivePpi: 72,
      liveFonts: true,
      transparency: true,
    });
    expect(bad.filter((r) => r.status === 'fail').length).toBeGreaterThan(4);
  });
});

describe('server verification', () => {
  test('all §40 probes pass on the fixture', async () => {
    const verified = await verifyPrepress();
    expect(verified.total).toBe(11);
    expect(verified.passed).toBe(11);
  });
});
