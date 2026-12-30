import { describe, expect, test } from 'bun:test';
import {
  adjustmentLayerMix,
  adjustmentsSummary,
  applyImage,
  autoAdjust,
  BLACK_WHITE_PRESETS,
  blackWhite,
  brightnessContrastValue,
  CURVE_PRESETS,
  channelMixer,
  colourBalance,
  colourLookup,
  curveLut,
  desaturate,
  equalizeLut,
  evaluateCurve,
  exposureValue,
  gradientMap,
  histogram,
  hslToRgb,
  hueRangeWeight,
  hueSaturation,
  invertRgb,
  levelsLut,
  levelsValue,
  luminance,
  posterizeValue,
  rgbToHsl,
  searchAdjustmentsCases,
  selectiveColour,
  shadowsHighlights,
  simplifyCurvePoints,
  thresholdValue,
  variationsStep,
  vibrance,
} from '@dockflow/plugin-image/functions/image-adjustments';

describe('image adjustments & tone verification (§50)', () => {
  test('catalogue search folds diacritics', () => {
    expect(adjustmentsSummary().total).toBe(12);
    expect(searchAdjustmentsCases('curves').length).toBeGreaterThan(0);
    expect(searchAdjustmentsCases('zzz-no-match')).toEqual([]);
  });

  test('brightness/contrast identity and legacy flatten', () => {
    expect(brightnessContrastValue(123, 0, 0)).toBeCloseTo(123);
    expect(brightnessContrastValue(200, 0, -100, true)).toBeCloseTo(127.5);
    expect(brightnessContrastValue(100, 10, 0)).toBeCloseTo(125.5);
  });

  test('levels LUT endpoints, gamma midpoint, output range', () => {
    const lut = levelsLut({ inputBlack: 10, inputWhite: 245 });
    expect(lut[0]).toBe(0);
    expect(lut[255]).toBe(255);
    expect(levelsValue(64, { gamma: 2 })).toBeCloseTo(127.5, 0);
    expect(levelsValue(255, { outputBlack: 20, outputWhite: 235 })).toBe(235);
    expect(levelsValue(0, { outputBlack: 20, outputWhite: 235 })).toBe(20);
  });

  test('curve LUTs are monotone and presets behave', () => {
    for (const preset of Object.values(CURVE_PRESETS)) {
      const lut = curveLut(preset);
      const direction = Math.sign(lut[255]! - lut[0]!) || 1;
      for (let i = 1; i < 256; i++) {
        expect((lut[i]! - lut[i - 1]!) * direction).toBeGreaterThanOrEqual(0);
      }
    }
    expect(evaluateCurve(CURVE_PRESETS.negative!, 0)).toBe(255);
    expect(evaluateCurve(CURVE_PRESETS.linear!, 77)).toBeCloseTo(77);
  });

  test('pencil simplification keeps endpoints and drops collinear points', () => {
    const simplified = simplifyCurvePoints(
      [
        { x: 0, y: 0 },
        { x: 64, y: 64 },
        { x: 128, y: 128 },
        { x: 255, y: 255 },
      ],
      2,
    );
    expect(simplified.length).toBe(2);
  });

  test('exposure preserves HDR headroom', () => {
    expect(exposureValue(200, 1, 0, 1)).toBeCloseTo(400);
    expect(exposureValue(128, -1, 0, 1)).toBeCloseTo(64);
  });

  test('HSL round-trips and hue ranges weight by sector', () => {
    const rgb = { r: 200, g: 40, b: 60 };
    const back = hslToRgb(rgbToHsl(rgb));
    expect(back.r).toBeCloseTo(rgb.r, 0);
    expect(back.g).toBeCloseTo(rgb.g, 0);
    expect(hueRangeWeight(0, 'reds')).toBe(1);
    expect(hueRangeWeight(120, 'reds')).toBe(0);
    expect(hueRangeWeight(120, 'reds', 100)).toBeGreaterThan(0);
  });

  test('hue/saturation range only touches its colours; vibrance spares grey', () => {
    const green = { r: 40, g: 200, b: 60 };
    const untouched = hueSaturation(green, {}, { reds: { hue: 90 } });
    expect(rgbToHsl(untouched).h).toBeCloseTo(rgbToHsl(green).h, 0);
    const grey = vibrance({ r: 90, g: 90, b: 90 }, 100, 0);
    expect(grey.r).toBe(grey.g);
    const muted = { r: 150, g: 120, b: 120 };
    expect(rgbToHsl(vibrance(muted, 100, 0)).s).toBeGreaterThan(rgbToHsl(muted).s);
  });

  test('colour balance preserve-luminosity holds luminance', () => {
    const mid = { r: 128, g: 128, b: 128 };
    const out = colourBalance(mid, { midtones: [80, -40, -80], preserveLuminosity: true });
    expect(luminance(out)).toBeCloseTo(128, 0);
    expect(out.r).toBeGreaterThan(out.b);
  });

  test('black & white presets and grey passthrough', () => {
    const red = { r: 255, g: 0, b: 0 };
    expect(blackWhite(red, BLACK_WHITE_PRESETS['red-filter']!).r).toBeGreaterThan(
      blackWhite(red, BLACK_WHITE_PRESETS.default!).r,
    );
    expect(blackWhite({ r: 77, g: 77, b: 77 }, BLACK_WHITE_PRESETS.infrared!).r).toBeCloseTo(77);
  });

  test('channel mixer, selective colour, identity LUT', () => {
    const mono = channelMixer(
      { r: 100, g: 200, b: 50 },
      {
        r: { r: 100, g: 0, b: 0 },
        g: { r: 0, g: 100, b: 0 },
        b: { r: 0, g: 0, b: 100 },
      },
      true,
    );
    expect(mono.r).toBe(100);
    expect(mono.r).toBe(mono.b);
    const selective = selectiveColour({ r: 200, g: 40, b: 60 }, 'reds', { c: 100 }, 'absolute');
    expect(selective.r).toBeLessThan(200);
    const cube = [0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 0, 1, 1, 1, 1, 1];
    const looked = colourLookup({ r: 10, g: 200, b: 90 }, 2, cube);
    expect(looked.r).toBeCloseTo(10, 0);
    expect(looked.g).toBeCloseTo(200, 0);
    expect(looked.b).toBeCloseTo(90, 0);
  });

  test('invert/posterize/threshold/gradient map/desaturate', () => {
    expect(invertRgb(invertRgb({ r: 1, g: 2, b: 3 }))).toEqual({ r: 1, g: 2, b: 3 });
    expect(posterizeValue(100, 4)).toBe(85);
    expect(thresholdValue(200, 128)).toBe(255);
    const mapped = gradientMap({ r: 255, g: 255, b: 255 }, [
      { pos: 0, colour: { r: 0, g: 0, b: 0 } },
      { pos: 1, colour: { r: 10, g: 20, b: 30 } },
    ]);
    expect(mapped).toEqual({ r: 10, g: 20, b: 30 });
    expect(desaturate({ r: 200, g: 40, b: 60 }).r).toBeCloseTo(120);
  });

  test('shadows/highlights lift and pull; equalize spreads', () => {
    const dark = { r: 30, g: 30, b: 30 };
    expect(luminance(shadowsHighlights(dark, { shadowsAmount: 100 }))).toBeGreaterThan(40);
    const bright = { r: 230, g: 230, b: 230 };
    expect(luminance(shadowsHighlights(bright, { highlightsAmount: 100 }))).toBeLessThan(220);
    const lut = equalizeLut(histogram([...Array(50).fill(50), ...Array(50).fill(200)]));
    expect(lut[50]).toBe(0);
    expect(lut[200]).toBe(255);
  });

  test('auto contrast is uniform, auto tone per-channel', () => {
    const bins = {
      r: histogram([...Array(90).fill(40), ...Array(10).fill(200)]),
      g: histogram([...Array(90).fill(80), ...Array(10).fill(160)]),
      b: histogram([...Array(90).fill(40), ...Array(10).fill(200)]),
    };
    const contrast = autoAdjust(bins, 'contrast', 5);
    expect(contrast.r.inputBlack).toBe(contrast.g.inputBlack);
    const tone = autoAdjust(bins, 'tone', 5);
    expect(tone.r.inputBlack).toBe(40);
    expect(tone.g.inputBlack).toBe(80);
  });

  test('variations, apply image and adjustment-layer mix', () => {
    expect(variationsStep({ r: 100, g: 100, b: 100 }, 'more-red').r).toBe(118);
    expect(variationsStep({ r: 100, g: 100, b: 100 }, 'more-cyan', true).r).toBe(94);
    const masked = applyImage({ r: 100, g: 100, b: 100 }, { r: 255, g: 255, b: 255 }, { mask: 0 });
    expect(masked.rgb.r).toBe(100);
    const half = adjustmentLayerMix(
      { r: 100, g: 100, b: 100 },
      { r: 200, g: 200, b: 200 },
      { opacity: 0.5 },
    );
    expect(half.r).toBeCloseTo(150);
  });
});
