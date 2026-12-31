import { describe, expect, test } from 'bun:test';
import {
  applyCubeLut,
  clipboardPlan,
  contrastGrade,
  contrastRatio,
  DIACRITICS_SAMPLE,
  decodeAco,
  decodeAse,
  decodeBmp,
  decodeIcoPng,
  decodePnm,
  decodeTga,
  decodeWbmp,
  describeDocument,
  describeLayer,
  detectFormat,
  dropPlan,
  effectiveReducedMotion,
  encodeAco,
  encodeAse,
  encodeBmp,
  encodeIco,
  encodePnm,
  encodeTga,
  encodeWbmp,
  formatByExtension,
  formatLocaleBytes,
  formatLocaleNumber,
  generateCubeLut,
  HIGH_CONTRAST_PALETTE,
  hasDiacritics,
  hexToRgb,
  KEYBOARD_COMMANDS,
  layerAnnouncement,
  nextFocusRegion,
  normalizeAccessibility,
  parseCubeLut,
  psdFidelityReport,
  type RawImage,
  rtlPlan,
  serializeCubeLut,
  toolTooltip,
} from '@dockflow/plugin-image/functions/image-access-formats';

const img = (
  w: number,
  h: number,
  fn: (x: number, y: number) => [number, number, number, number],
): RawImage => {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(fn(x, y), (y * w + x) * 4);
  return { width: w, height: h, data };
};
const sample = img(5, 3, (x, y) => [x * 50, y * 100, (x + y) * 30, 128 + x * 20]);

describe('accessibility prefs + keyboard + descriptions', () => {
  test('normalize clamps and repairs junk', () => {
    const p = normalizeAccessibility({
      uiFontScale: 9,
      cursorSize: 'huge',
      locale: 'sk',
      focusRingWidth: 0,
    });
    expect(p.uiFontScale).toBe(2);
    expect(p.cursorSize).toBe('normal');
    expect(p.locale).toBe('sk');
    expect(p.focusRingWidth).toBe(1);
    expect(normalizeAccessibility(null).announceLayerChanges).toBe(true);
  });
  test('reduced motion + focus cycling', () => {
    expect(effectiveReducedMotion(normalizeAccessibility({ reducedMotion: 'system' }), true)).toBe(
      true,
    );
    expect(effectiveReducedMotion(normalizeAccessibility({ reducedMotion: 'off' }), true)).toBe(
      false,
    );
    expect(nextFocusRegion('canvas')).toBe('layers-panel');
    expect(nextFocusRegion('toolbar', true)).toBe('status-bar');
    const keyboardCommandsIds = KEYBOARD_COMMANDS.map((entry) => entry.id);
    expect(new Set(keyboardCommandsIds).size).toBe(keyboardCommandsIds.length);
    expect([...keyboardCommandsIds].sort()).toEqual([
      'colour.default',
      'colour.swap',
      'edit.copyMerged',
      'edit.fill',
      'edit.freeTransform',
      'edit.pasteInPlace',
      'edit.redo',
      'edit.undo',
      'file.close',
      'file.new',
      'file.open',
      'file.save',
      'file.saveAs',
      'layer.bringForward',
      'layer.clipping',
      'layer.group',
      'layer.mergeDown',
      'layer.mergeVisible',
      'layer.new',
      'layer.sendBackward',
      'layer.stampVisible',
      'layer.ungroup',
      'layer.viaCopy',
      'nudge',
      'paint.brushLarger',
      'paint.brushSmaller',
      'paint.hardness',
      'paint.preciseCursor',
      'panels.cycle',
      'panels.toggle',
      'select.all',
      'select.feather',
      'select.inverse',
      'select.none',
      'select.reselect',
      'tool.brush',
      'tool.clone',
      'tool.crop',
      'tool.cycleGroup',
      'tool.dodge',
      'tool.eraser',
      'tool.eyedropper',
      'tool.gradient',
      'tool.hand',
      'tool.healing',
      'tool.historyBrush',
      'tool.lasso',
      'tool.marquee',
      'tool.move',
      'tool.pathSelect',
      'tool.pen',
      'tool.rotateView',
      'tool.shape',
      'tool.type',
      'tool.wand',
      'tool.zoom',
      'type.alignCentre',
      'type.alignLeft',
      'type.alignRight',
      'type.justify',
      'view.actual',
      'view.extras',
      'view.fit',
      'view.gamut',
      'view.grid',
      'view.guides',
      'view.proof',
      'view.quickMask',
      'view.rulers',
      'view.screenMode',
    ]);
    expect(
      KEYBOARD_COMMANDS.every(
        (command) => command.keys && command.label.en && command.label.cs && command.label.sk,
      ),
    ).toBe(true);
    expect(KEYBOARD_COMMANDS.find((c) => c.id === 'tool.brush')?.label.cs).toContain('Štětec');
  });
  test('screen-reader descriptions localised with alt text', () => {
    const layer = {
      id: '1',
      name: 'Pozadí',
      kind: 'raster',
      visible: false,
      opacity: 0.5,
      altText: 'Hory při západu',
    };
    expect(describeLayer(layer, 'cs')).toContain('skrytá');
    expect(describeLayer(layer, 'cs')).toContain('Hory');
    const doc = {
      name: 'Foto',
      width: 800,
      height: 600,
      layers: [layer],
      altText: 'Krajina',
      colorMode: 'rgb',
      bitDepth: 8,
    };
    expect(describeDocument(doc, 'sk')).toContain('800 × 600');
    expect(layerAnnouncement('selected', layer, 'en')).toStartWith('Selected:');
  });
  test('contrast grades + high-contrast palette passes AAA', () => {
    const black = hexToRgb('#000000')!;
    const white = hexToRgb('#ffffff')!;
    expect(contrastRatio(black, white)).toBeCloseTo(21, 0);
    expect(contrastGrade(contrastRatio(black, white)).aaaNormal).toBe(true);
    const bg = hexToRgb(HIGH_CONTRAST_PALETTE.background)!;
    for (const key of ['text', 'mutedText', 'accent', 'focusRing'] as const) {
      expect(contrastRatio(hexToRgb(HIGH_CONTRAST_PALETTE[key])!, bg)).toBeGreaterThanOrEqual(7);
    }
  });
  test('locale formatting + diacritics + tooltips + rtl', () => {
    expect(formatLocaleNumber(1234567, 'en')).toBe('1,234,567');
    expect(formatLocaleNumber(1234567, 'cs')).toContain('234');
    expect(formatLocaleBytes(2048, 'en')).toContain('kB');
    expect(hasDiacritics(DIACRITICS_SAMPLE)).toBe(true);
    expect(toolTooltip('brush', 'sk').fallback).toBe(false);
    expect(toolTooltip('unknown-tool', 'en').fallback).toBe(true);
    expect(rtlPlan(true).neverMirrored).toContain('canvas-pixels');
  });
});

describe('format registry + detection', () => {
  test('registry covers §26 incl presets', () => {
    expect(formatByExtension('.psd')?.id).toBe('psd');
    expect(formatByExtension('cube')?.write).toBe('full');
    expect(formatByExtension('heic')?.read).toBe('partial');
  });
  test('magic bytes', () => {
    expect(detectFormat(new TextEncoder().encode('8BPS\x00\x01'))).toBe('psd');
    expect(detectFormat(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0]))).toBe('png');
    expect(detectFormat(encodeBmp(sample))).toBe('bmp');
    expect(detectFormat(encodeAse([{ name: 'A', r: 1, g: 2, b: 3 }]))).toBe('ase');
    expect(detectFormat(new TextEncoder().encode('P6\n1 1\n255\n'))).toBe('pnm');
  });
});

describe('pixel codecs round-trip', () => {
  test('BMP 32-bit preserves alpha, 24-bit opaque', () => {
    const back = decodeBmp(encodeBmp(sample));
    expect([...back.data]).toEqual([...sample.data]);
    const back24 = decodeBmp(encodeBmp(sample, false));
    expect(back24.data[3]).toBe(255);
    expect(back24.data[0]).toBe(sample.data[0]);
  });
  test('TGA RLE + raw round-trip incl runs', () => {
    const flat = img(40, 4, (x) => (x < 20 ? [255, 0, 0, 255] : [x, x, x, 200]));
    expect([...decodeTga(encodeTga(flat)).data]).toEqual([...flat.data]);
    expect([...decodeTga(encodeTga(sample, false)).data]).toEqual([...sample.data]);
  });
  test('PNM family', () => {
    expect([...decodePnm(encodePnm(sample, 'pam')).data]).toEqual([...sample.data]);
    const ppm = decodePnm(encodePnm(sample, 'ppm'));
    expect(ppm.data[0]).toBe(sample.data[0]);
    expect(ppm.data[3]).toBe(255);
    const pgm = decodePnm(encodePnm(sample, 'pgm'));
    expect(pgm.data[0]).toBe(pgm.data[1]);
    const pbm = decodePnm(
      encodePnm(
        img(8, 1, (x) => (x < 4 ? [0, 0, 0, 255] : [255, 255, 255, 255])),
        'pbm',
      ),
    );
    expect(pbm.data[0]).toBe(0);
    expect(pbm.data[4 * 4]).toBe(255);
    const ascii = decodePnm(new TextEncoder().encode('P3\n# c\n2 1\n255\n255 0 0 0 255 0\n'));
    expect([...ascii.data]).toEqual([255, 0, 0, 255, 0, 255, 0, 255]);
  });
  test('ICO + WBMP', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    expect([...decodeIcoPng(encodeIco(png, 32, 32))]).toEqual([...png]);
    const mono = img(9, 2, (x, y) => ((x + y) % 2 ? [255, 255, 255, 255] : [0, 0, 0, 255]));
    const back = decodeWbmp(encodeWbmp(mono));
    expect(back.width).toBe(9);
    expect(back.data[0]).toBe(0);
    expect(back.data[4]).toBe(255);
  });
});

describe('swatches + LUT', () => {
  const swatches = [
    { name: 'Červená', r: 200, g: 30, b: 40 },
    { name: 'Blue', r: 0, g: 80, b: 255 },
  ];
  test('ACO + ASE round-trip with diacritics names', () => {
    expect(decodeAco(encodeAco(swatches))).toEqual(swatches);
    expect(decodeAse(encodeAse(swatches))).toEqual(swatches);
  });
  test('cube LUT parse/serialise/apply', () => {
    const lut = generateCubeLut(4, 'mono');
    const parsed = parseCubeLut(serializeCubeLut(lut));
    expect(parsed.size).toBe(4);
    const out = applyCubeLut(
      img(1, 1, () => [255, 0, 0, 255]),
      parsed,
    );
    expect(out.data[0]).toBe(out.data[1]);
    expect(out.data[0]).toBeGreaterThan(40);
    const identity = applyCubeLut(sample, generateCubeLut(8, 'identity'));
    expect(Math.abs(identity.data[4]! - sample.data[4]!)).toBeLessThanOrEqual(2);
    expect(() => parseCubeLut('LUT_3D_SIZE 2\n0 0 0\n')).toThrow();
  });
});

describe('fidelity + clipboard/drop plans', () => {
  test('psd fidelity flags oversize + flattened smart filters', () => {
    const report = psdFidelityReport({
      name: 'Big',
      width: 31000,
      height: 100,
      layers: [{ id: '1', name: 'A', visible: true, opacity: 1, smartFilters: [{}] }],
    });
    expect(report.format).toBe('psb');
    expect(report.warnings.some((w) => w.includes('30,000'))).toBe(true);
    expect(report.warnings.some((w) => w.includes('smart filters'))).toBe(true);
  });
  test('clipboard + drop plans honest about status', () => {
    expect(clipboardPlan('copy-merged', false).scope).toBe('composite');
    const plan = dropPlan(['a.png', 'b.heic', 'c.xyz']);
    expect(plan[0]!.action).toBe('open-as-document');
    expect(plan[1]!.action).toBe('open-as-document');
    expect(plan[2]!.action).toBe('reject');
  });
});
