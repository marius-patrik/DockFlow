import { describe, expect, test } from 'bun:test';
import { normalizeAdjustmentDefaults } from '@dockflow/plugin-image/functions/image-adjustment-defaults';
import sharp from 'sharp';
import { floatTiff, floatTiffPixels } from '../../../packages/server/src/image-hdr';
import {
  applyHdrToningCurve,
  hdrAcrSettings,
  mergeHdrLayers,
} from '../../../packages/server/src/image-merge';
import { developFloatRadiance, developLayer } from '../../../packages/server/src/image-raw';

async function solidLayer(id: string, value: number, width = 32, height = 24) {
  const data = Buffer.alloc(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = value;
    data[i + 1] = Math.round(value * 0.6);
    data[i + 2] = Math.round(value * 0.3);
    data[i + 3] = 255;
  }
  const png = await sharp(data, { raw: { width, height, channels: 4 } })
    .png()
    .toBuffer();
  return {
    id,
    name: id,
    visible: true,
    opacity: 1,
    blendMode: 'normal' as const,
    pngBase64: png.toString('base64'),
  };
}

async function previewMean(pngBase64: string): Promise<number> {
  const { data } = await sharp(Buffer.from(pngBase64, 'base64'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += data[i]!;
  return sum / (data.length / 4);
}

describe('Merge to HDR toning curve', () => {
  test('curve lifts luminance by ratio and preserves colour ratios', () => {
    const toned = new Float32Array([100, 50, 25, 255]);
    applyHdrToningCurve(toned, [
      { x: 0, y: 40 },
      { x: 255, y: 255 },
    ]);
    expect(toned[0]!).toBeGreaterThan(100);
    expect(toned[1]! / toned[0]!).toBeCloseTo(0.5, 5);
    expect(toned[2]! / toned[0]!).toBeCloseTo(0.25, 5);
  });

  test('end segments extrapolate past white instead of clamping', () => {
    const toned = new Float32Array([300, 300, 300, 255]);
    applyHdrToningCurve(toned, [
      { x: 0, y: 0 },
      { x: 200, y: 240 },
    ]);
    // Slope 1.2 extrapolated: 300 -> 360.
    expect(toned[0]!).toBeCloseTo(360, 3);
  });

  test('invalid curves refuse by name', () => {
    expect(() => applyHdrToningCurve(new Float32Array(4), [{ x: 0, y: 0 }])).toThrow(
      '2..32 points',
    );
    expect(() =>
      applyHdrToningCurve(new Float32Array(4), [
        { x: 10, y: 0 },
        { x: 10, y: 9 },
      ]),
    ).toThrow('strictly increasing');
    expect(() =>
      applyHdrToningCurve(new Float32Array(4), [
        { x: 0, y: 0 },
        { x: 300, y: 9 },
      ]),
    ).toThrow('outside');
  });

  test('merge preview follows the curve; master radiance is untouched', async () => {
    const layers = [
      await solidLayer('dark', 40),
      await solidLayer('mid', 110),
      await solidLayer('bright', 200),
    ];
    const plain = await mergeHdrLayers(layers, { exposuresEv: [-2, 0, 2] });
    const curved = await mergeHdrLayers(layers, {
      exposuresEv: [-2, 0, 2],
      curvePoints: [
        { x: 0, y: 90 },
        { x: 255, y: 255 },
      ],
    });
    expect(await previewMean(curved.pngBase64)).toBeGreaterThan(
      (await previewMean(plain.pngBase64)) + 10,
    );
    expect(curved.floatTiffBase64).toBe(plain.floatTiffBase64);
  });
});

describe('complete toning in Camera Raw', () => {
  test('merge toning seeds ACR settings, gamma folds into the curve', () => {
    const seed = hdrAcrSettings({
      exposure: 1.5,
      gamma: 2,
      detail: 40,
      shadow: 25,
      highlight: -30,
      vibrance: 10,
      saturation: -5,
    });
    expect(seed.exposure).toBe(1.5);
    expect(seed.clarity).toBe(40);
    expect(seed.shadows).toBe(25);
    expect(seed.highlights).toBe(-30);
    const mid = seed.curvePoints!.find((point) => point.x === 128)!;
    // 255 * (128/255)^(1/2) ≈ 180.
    expect(mid.y).toBeGreaterThan(170);
    expect(mid.y).toBeLessThan(190);
    expect(hdrAcrSettings({}).curvePoints).toBeUndefined();
  });

  test('float develop recovers highlights far above white via exposure', () => {
    const radiance = new Float32Array([4, 2, 1, 1, 0.05, 0.05, 0.05, 1]);
    const atZero = developFloatRadiance(radiance, 2, 1, { exposure: 0 });
    const pulled = developFloatRadiance(radiance, 2, 1, { exposure: -3 });
    // 4.0 radiance at 0 EV is near-white; at -3 EV it lands mid-grey,
    // which an 8-bit-clamped source could never recover.
    expect(atZero[0]!).toBeGreaterThan(220);
    expect(pulled[0]!).toBeGreaterThan(120);
    expect(pulled[0]!).toBeLessThan(210);
    expect(pulled[0]!).toBeGreaterThan(pulled[1]!);
    expect(pulled[1]!).toBeGreaterThan(pulled[2]!);
  });

  test('float develop shadows/highlights and curve act in shoulder space', () => {
    const radiance = new Float32Array([0.02, 0.02, 0.02, 1]);
    const plain = developFloatRadiance(radiance, 1, 1, {});
    const lifted = developFloatRadiance(radiance, 1, 1, { shadows: 100 });
    const curved = developFloatRadiance(radiance, 1, 1, {
      curvePoints: [
        { x: 0, y: 80 },
        { x: 255, y: 255 },
      ],
    });
    expect(lifted[0]!).toBeGreaterThan(plain[0]!);
    expect(curved[0]!).toBeGreaterThan(plain[0]! + 20);
  });

  test('developLayer re-renders from the float master, master unchanged', async () => {
    const radiance = new Float32Array(4 * 4 * 4);
    for (let i = 0; i < radiance.length; i += 4) {
      radiance[i] = 3;
      radiance[i + 1] = 1.5;
      radiance[i + 2] = 0.75;
      radiance[i + 3] = 1;
    }
    const master = floatTiff(4, 4, radiance).toString('base64');
    const base = await solidLayer('hdr', 250, 4, 4);
    const layer = {
      ...base,
      floatTiffBase64: master,
      floatMasterBitDepth: 32 as const,
      rawSourcePngBase64: base.pngBase64,
      rawFloatSource: true,
      rawSettings: {},
      rawMasks: [],
    };
    const doc = { width: 4, height: 4, layers: [layer] } as never;
    const developed = await developLayer(doc, layer, { exposure: -2 }, []);
    expect(developed.floatTiffBase64).toBe(master);
    expect(developed.rawFloatSource).toBe(true);
    const mean = await previewMean(developed.pngBase64);
    expect(mean).toBeGreaterThan(90);
    expect(mean).toBeLessThan(220);
    const pixels = floatTiffPixels(Buffer.from(developed.floatTiffBase64!, 'base64'));
    expect(pixels!.rgba[0]!).toBeCloseTo(3, 5);
  });

  test('missing float master refuses instead of developing the preview', async () => {
    const base = await solidLayer('hdr', 200, 4, 4);
    const layer = { ...base, rawFloatSource: true, rawSettings: {}, rawMasks: [] };
    await expect(
      developLayer({ width: 4, height: 4, layers: [layer] } as never, layer, {}, []),
    ).rejects.toThrow('float source is missing');
  });
});

describe('adjustment save defaults', () => {
  test('junk degrades to built-ins', () => {
    const defaults = normalizeAdjustmentDefaults('nonsense');
    expect(defaults['shadows-highlights']!.shadowAmount).toBe(0.35);
    expect(defaults['hdr-toning']!.hdrMethod).toBe('local-adaptation');
  });

  test('saved values clamp, merge over built-ins, invalid method drops', () => {
    const defaults = normalizeAdjustmentDefaults({
      'shadows-highlights': { shadowAmount: 4, shadowRadius: 9999, bogus: { nested: true } },
      'hdr-toning': { hdrMethod: 'not-a-method', hdrStrength: 80 },
      'Bad Type!': { x: 1 },
    });
    expect(defaults['shadows-highlights']!.shadowAmount).toBe(1);
    expect(defaults['shadows-highlights']!.shadowRadius).toBe(250);
    expect(defaults['shadows-highlights']!.highlightAmount).toBe(0.35);
    expect(defaults['shadows-highlights']!.bogus).toBeUndefined();
    expect(defaults['hdr-toning']!.hdrMethod).toBe('local-adaptation');
    expect(defaults['hdr-toning']!.hdrStrength).toBe(80);
    expect(defaults['Bad Type!']).toBeUndefined();
  });

  test('curve points validate, clamp and sort', () => {
    const defaults = normalizeAdjustmentDefaults({
      'hdr-toning': {
        curvePoints: [
          { x: 255, y: 999 },
          { x: 0, y: -999 },
        ],
      },
    });
    expect(defaults['hdr-toning']!.curvePoints).toEqual([
      { x: 0, y: -255 },
      { x: 255, y: 510 },
    ]);
  });
});
