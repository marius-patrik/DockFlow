import { describe, expect, test } from 'bun:test';
import {
  ADJUSTMENT_CASES,
  adjustmentExpectationMet,
  BLEND_SWATCHES,
  depthRoundTrip,
  exportMatrix,
  panelMatrix,
  referenceBlend,
  sizeTiers,
  verificationCatalogue,
} from '@dockflow/plugin-image/functions/image-verification';

describe('image verification matrices (§34)', () => {
  test('reference blend formulas match known values', () => {
    expect(referenceBlend('multiply', [200, 100, 50], [30, 160, 220])).toEqual([24, 63, 43]);
    expect(referenceBlend('screen', [0, 0, 0], [30, 160, 220])).toEqual([30, 160, 220]);
    expect(referenceBlend('difference', [200, 100, 50], [30, 160, 220])).toEqual([170, 60, 170]);
    expect(referenceBlend('normal', [1, 2, 3], [30, 160, 220])).toEqual([30, 160, 220]);
    expect(referenceBlend('darker-color', [200, 200, 200], [10, 10, 10])).toEqual([10, 10, 10]);
    expect(referenceBlend('lighter-color', [200, 200, 200], [10, 10, 10])).toEqual([200, 200, 200]);
  });

  test('blend identities: multiply by white, screen by black, overlay by mid-gray', () => {
    for (const { dst } of BLEND_SWATCHES) {
      expect(referenceBlend('multiply', dst, [255, 255, 255])).toEqual(dst);
      expect(referenceBlend('screen', dst, [0, 0, 0])).toEqual(dst);
      const overlay = referenceBlend('overlay', dst, [128, 128, 128]);
      overlay.forEach((v, c) => {
        expect(Math.abs(v - dst[c]!)).toBeLessThanOrEqual(2);
      });
    }
  });

  test('bit-depth round-trips are lossless at 8-bit values', () => {
    for (const depth of [8, 16, 32] as const)
      for (const v of [0, 1, 17, 128, 200, 254, 255]) expect(depthRoundTrip(v, depth)).toBe(v);
  });

  test('adjustment cases cover 23 types with unique ids', () => {
    expect(ADJUSTMENT_CASES.length).toBe(24);
    const types = new Set(ADJUSTMENT_CASES.map((c) => c.type));
    expect(types.size).toBe(23);
    for (const t of [
      'color-lookup',
      'selective-color',
      'shadows-highlights',
      'hdr-toning',
      'desaturate',
      'match-color',
      'replace-color',
      'equalize',
      'variations',
    ])
      expect(types.has(t)).toBe(true);
  });

  test('adjustment expectations evaluate properties', () => {
    expect(adjustmentExpectationMet('identity', [10, 20, 30], [10, 20, 30])).toBe(true);
    expect(adjustmentExpectationMet('inverted', [10, 20, 30], [245, 235, 225])).toBe(true);
    expect(adjustmentExpectationMet('gray', [200, 80, 40], [120, 120, 120])).toBe(true);
    expect(adjustmentExpectationMet('brighter', [100, 100, 100], [90, 90, 90])).toBe(false);
  });

  test('export matrix has all 24 formats with honest status rows', () => {
    const rows = exportMatrix();
    expect(rows.length).toBe(24);
    const byId = new Map(rows.map((r) => [r.format, r]));
    expect(byId.get('dpx')!.bitDepths).toEqual([8, 10, 12, 16, 32]);
    expect(byId.get('cineon')!.transparency).toBe('flattened');
    expect(byId.get('png')!.transparency).toBe('alpha');
    expect(byId.get('jpeg')!.transparency).toBe('flattened');
    expect(byId.get('heic')!.transparency).toBe('status');
    expect(byId.get('jxl')!.icc).toBe('embed');
    expect(byId.get('jxl')!.bitDepths).toEqual([8, 16]);
    expect(byId.get('jxl')!.write).toBe('partial');
    expect(byId.get('psb')!.write).toBe('partial');
    expect(byId.get('jp2')!.bitDepths).toEqual([8, 16]);
    expect(byId.get('jp2')!.write).toBe('partial');
    for (const row of rows) expect(row.note.length).toBeGreaterThan(0);
  });

  test('panel matrix covers the catalogue with capabilities', () => {
    const rows = panelMatrix();
    expect(rows.map((r) => r.id)).toEqual([
      'layers',
      'channels',
      'paths',
      'properties',
      'adjustments',
      'libraries',
      'colour',
      'swatches',
      'gradients',
      'patterns',
      'brushes',
      'brush-settings',
      'clone-source',
      'history',
      'actions',
      'tool-presets',
      'navigator',
      'histogram',
      'info',
      'character',
      'paragraph',
      'character-styles',
      'paragraph-styles',
      'glyphs',
      'layer-comps',
      'notes',
      'timeline',
      'measurement-log',
      'comments',
      'discover',
      '3d',
      'learn',
      'extensions',
      'type-shapes',
      'camera-raw',
      'ai',
      'analysis',
      'timeline-variables',
      'automation',
      'workspace',
    ]);
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
    for (const row of rows)
      expect(row.capabilities).toEqual(
        expect.arrayContaining([
          'open',
          'close',
          'dock',
          'float',
          'search',
          'options',
          'persistence',
        ]),
      );
  });

  test('size tiers compute tiles, mips and backing bytes', () => {
    const tiers = sizeTiers();
    expect(tiers.length).toBe(7);
    const psb = tiers.find((t) => t.id === 'psb-30k')!;
    expect(psb.withinLimits).toBe(true);
    expect(psb.tiles).toBeGreaterThan(10000);
    const hdr = tiers.find((t) => t.id === 'hdr-32')!;
    expect(hdr.estimatedBytes).toBe(4096 * 4096 * 16 * 6);
  });

  test('catalogue lists five sections', () => {
    const cat = verificationCatalogue();
    expect(cat.sections.map((s) => s.id)).toEqual([
      'blend',
      'adjustments',
      'export',
      'panels',
      'sizes',
    ]);
  });
});
