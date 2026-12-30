import { describe, expect, test } from 'bun:test';
import {
  bakeLut,
  exportExtrasSummary,
  format3dlLut,
  formatCubeLut,
  lutFormatStatus,
  normalizeLutSize,
  packageManifestText,
  pathsToEps,
  planPackage,
  searchExportExtrasCases,
  workPathToSvgData,
} from '@dockflow/plugin-image/functions/image-export-extras';

describe('image export extras catalogue', () => {
  test('summary counts handled/partial', () => {
    const summary = exportExtrasSummary();
    expect(summary.cases).toBe(6);
    expect(summary.handled + summary.partial).toBe(6);
    expect(searchExportExtrasCases('package').length).toBeGreaterThan(0);
    expect(searchExportExtrasCases('zzz-no-match')).toEqual([]);
  });
});

describe('LUT bake + formats', () => {
  test('identity bake is the grid itself, red fastest', () => {
    const grid = bakeLut(2, (r, g, b) => [r, g, b]);
    expect(grid).toHaveLength(8);
    expect(grid[0]).toEqual([0, 0, 0]);
    expect(grid[1]).toEqual([1, 0, 0]);
    expect(grid[7]).toEqual([1, 1, 1]);
  });
  test('invert bake flips every channel and clamps', () => {
    const grid = bakeLut(3, (r, g, b) => [255 - r, 300 - g, -b]);
    expect(grid[0]).toEqual([1, 1, 0]);
    expect(grid[26]![0]).toBe(0);
  });
  test('size normalisation clamps', () => {
    expect(normalizeLutSize(undefined)).toBe(33);
    expect(normalizeLutSize(1)).toBe(2);
    expect(normalizeLutSize(500)).toBe(64);
    expect(normalizeLutSize(17)).toBe(17);
  });
  test('.cube header + entry count', () => {
    const text = formatCubeLut(
      'My "grade"',
      2,
      bakeLut(2, (r, g, b) => [r, g, b]),
    );
    expect(text).toContain('LUT_3D_SIZE 2');
    expect(text).toContain(`TITLE "My 'grade'"`);
    const data = text.split('\n').filter((l) => /^[01]\./.test(l));
    expect(data).toHaveLength(8);
    expect(data[1]).toBe('1.000000 0.000000 0.000000');
  });
  test('.3dl shaper + 12-bit entries', () => {
    const text = format3dlLut(
      2,
      bakeLut(2, (r, g, b) => [r, g, b]),
    );
    const lines = text.trim().split('\n');
    expect(lines[1]).toBe('0 4095');
    expect(lines).toHaveLength(2 + 8);
    expect(lines[3]).toBe('4095 0 0');
  });
  test('.look/.icc are honest status-only', () => {
    expect(lutFormatStatus('cube').supported).toBe(true);
    expect(lutFormatStatus('look').supported).toBe(false);
    expect(lutFormatStatus('icc').note).toContain('slice 29');
  });
});

describe('package plan', () => {
  const layers = [
    {
      id: '1',
      name: 'Hero',
      placed: {
        linked: true,
        sourceName: 'hero.png',
        sourceRef: 'assets/hero.png',
        sourceWidth: 800,
        sourceHeight: 600,
      },
    },
    {
      id: '2',
      name: 'Hero copy',
      placed: { linked: true, sourceName: 'hero.png', sourceWidth: 800, sourceHeight: 600 },
      smartSourcePngBase64: 'aGk=',
    },
    {
      id: '3',
      name: 'Title',
      text: { fontFamily: 'Inter', fontSize: 48, bold: true },
    },
    {
      id: '4',
      name: 'Caption',
      text: { fontFamily: 'Inter', fontSize: 14, italic: true },
    },
    { id: '5', name: 'Stock', stock: { assetId: 's1', licensed: false } },
  ];
  test('dedupes names, warns on missing linked ref + unlicensed stock', () => {
    const plan = planPackage(layers);
    expect(plan.assets.map((a) => a.packageName)).toEqual(['hero.png', 'hero-2.png', 'Stock.png']);
    expect(plan.assets[0]!.collectable).toBe(true);
    expect(plan.warnings.some((w) => w.includes('unlicensed'))).toBe(true);
    expect(plan.warnings.some((w) => w.includes('not copied'))).toBe(true);
  });
  test('fonts aggregated with styles/sizes/layers', () => {
    const plan = planPackage(layers);
    expect(plan.fonts).toHaveLength(1);
    expect(plan.fonts[0]!.styles).toEqual(['Bold', 'Italic']);
    expect(plan.fonts[0]!.sizes).toEqual([14, 48]);
    expect(plan.fonts[0]!.layers).toEqual(['Title', 'Caption']);
  });
  test('manifest lists assets, fonts, warnings', () => {
    const plan = planPackage(layers);
    const text = packageManifestText('Doc', plan, [
      { packageName: 'hero.png', bytes: 123, status: 'copied linked file' },
    ]);
    expect(text).toContain('hero.png (linked');
    expect(text).toContain('123 bytes');
    expect(text).toContain('Inter [Bold, Italic]');
  });
  test('empty document packages cleanly', () => {
    const plan = planPackage([]);
    expect(plan.assets).toEqual([]);
    expect(plan.fonts).toEqual([]);
  });
});

describe('paths export', () => {
  const path = {
    id: 'p1',
    name: 'Outline',
    closed: true,
    points: [
      { x: 0, y: 0, outX: 10, outY: 0 },
      { x: 100, y: 0, inX: 90, inY: 0 },
      { x: 100, y: 50 },
    ],
  };
  test('svg data uses cubic where handles exist, closes', () => {
    const d = workPathToSvgData(path);
    expect(d.startsWith('M 0 0 C 10 0 90 0 100 0')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
  });
  test('eps flips y, strokes, has bbox', () => {
    const eps = pathsToEps('Doc', 200, 100, [path]);
    expect(eps).toContain('%!PS-Adobe-3.0 EPSF-3.0');
    expect(eps).toContain('%%BoundingBox: 0 0 200 100');
    expect(eps).toContain('0 100 moveto');
    expect(eps).toContain('curveto');
    expect(eps).toContain('closepath');
    expect(eps.trimEnd().endsWith('%%EOF')).toBe(true);
  });
  test('open straight path has no closepath', () => {
    const eps = pathsToEps('Doc', 10, 10, [
      {
        id: 'p',
        name: 'Line',
        closed: false,
        points: [
          { x: 0, y: 0 },
          { x: 5, y: 5 },
        ],
      },
    ]);
    expect(eps.match(/closepath|lineto|moveto/g)).toEqual(['moveto', 'lineto']);
    expect(eps).toContain('5 5 lineto');
  });
});
