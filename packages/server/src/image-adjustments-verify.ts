/**
 * Image slice 35 (§50): server adjustments & tone engine — live
 * document adjustment report, split test-chart preview,
 * deterministic verification probes per catalogue case.
 * Pure rules live in plugins/image/functions/image-adjustments.ts.
 */

import {
  ADJUSTMENTS_CASES,
  adjustmentLayerMix,
  applyImage,
  autoAdjust,
  autoLevelsEndpoints,
  BLACK_WHITE_PRESETS,
  blackWhite,
  brightnessContrastValue,
  CALCULATIONS_RESULTS,
  CURVE_PRESETS,
  channelMixer,
  channelStats,
  colourBalance,
  colourize,
  colourLookup,
  curveLut,
  desaturate,
  equalizeLut,
  evaluateCurve,
  exposureValue,
  eyedropperLevels,
  gradientMap,
  hdrToning,
  histogram,
  hueSaturation,
  invertRgb,
  levelsLut,
  levelsValue,
  luminance,
  matchColour,
  photoFilter,
  posterizeValue,
  type Rgb,
  replaceColour,
  rgbToHsl,
  selectiveColour,
  shadowsHighlights,
  simplifyCurvePoints,
  smoothDrawCurve,
  thresholdValue,
  variationsStep,
  vibrance,
} from '@dockflow/plugin-image/functions/image-adjustments';
import sharp from 'sharp';
import type { ImageDocument } from './image-core';

export function adjustmentsReport(doc: ImageDocument) {
  const adjustmentLayers = doc.layers.filter((layer) => layer.kind === 'adjustment');
  const byType: Record<string, number> = {};
  for (const layer of adjustmentLayers) {
    const type = layer.adjustment?.type ?? 'unknown';
    byType[type] = (byType[type] ?? 0) + 1;
  }
  return {
    width: doc.width,
    height: doc.height,
    layers: doc.layers.length,
    adjustmentLayers: adjustmentLayers.length,
    adjustmentTypes: byType,
    clippedAdjustments: adjustmentLayers.filter((layer) => layer.clipped).length,
    maskedAdjustments: adjustmentLayers.filter((layer) => layer.maskPngBase64).length,
    colourMode: doc.colorMode ?? 'rgb',
    bitDepth: doc.bitDepth ?? 8,
  };
}

export type PreviewAdjustment =
  | 'levels'
  | 'curves'
  | 'hue-saturation'
  | 'vibrance'
  | 'black-white'
  | 'colour-balance'
  | 'invert'
  | 'posterize';

function previewAdjust(rgb: Rgb, adjustment: PreviewAdjustment, amount: number): Rgb {
  switch (adjustment) {
    case 'levels':
      return {
        r: levelsValue(rgb.r, { gamma: 1 + amount / 100 }),
        g: levelsValue(rgb.g, { gamma: 1 + amount / 100 }),
        b: levelsValue(rgb.b, { gamma: 1 + amount / 100 }),
      };
    case 'curves': {
      const lut = curveLut([
        { x: 0, y: 0 },
        { x: 128, y: 128 + amount * 0.6 },
        { x: 255, y: 255 },
      ]);
      return {
        r: lut[Math.round(rgb.r)] ?? rgb.r,
        g: lut[Math.round(rgb.g)] ?? rgb.g,
        b: lut[Math.round(rgb.b)] ?? rgb.b,
      };
    }
    case 'hue-saturation':
      return hueSaturation(rgb, { hue: amount * 1.8, saturation: amount });
    case 'vibrance':
      return vibrance(rgb, amount, 0);
    case 'black-white':
      return blackWhite(rgb, BLACK_WHITE_PRESETS.default!);
    case 'colour-balance':
      return colourBalance(rgb, {
        midtones: [amount, -amount / 2, -amount],
        preserveLuminosity: true,
      });
    case 'invert':
      return invertRgb(rgb);
    case 'posterize':
      return {
        r: posterizeValue(rgb.r, 2 + Math.round(Math.abs(amount) / 12)),
        g: posterizeValue(rgb.g, 2 + Math.round(Math.abs(amount) / 12)),
        b: posterizeValue(rgb.b, 2 + Math.round(Math.abs(amount) / 12)),
      };
  }
}

/**
 * Server-rendered test chart (grey ramp + colour patches) sized to
 * the document aspect, adjustment applied to the right half so
 * before/after compare in one PNG.
 */
export async function adjustmentsPreview(
  doc: ImageDocument,
  input: { adjustment: PreviewAdjustment; amount: number },
) {
  const width = 256;
  const height = Math.max(
    64,
    Math.min(256, Math.round((256 * doc.height) / Math.max(1, doc.width))),
  );
  const patches: Rgb[] = [
    { r: 200, g: 40, b: 60 },
    { r: 240, g: 180, b: 40 },
    { r: 60, g: 180, b: 90 },
    { r: 40, g: 160, b: 200 },
    { r: 60, g: 80, b: 220 },
    { r: 180, g: 60, b: 200 },
    { r: 220, g: 170, b: 140 },
    { r: 90, g: 110, b: 130 },
  ];
  const data = Buffer.alloc(width * height * 4, 255);
  let beforeSum = 0;
  let afterSum = 0;
  let samples = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const ramp = (x / (width - 1)) * 255;
      const base: Rgb =
        y < height / 2
          ? { r: ramp, g: ramp, b: ramp }
          : patches[Math.min(patches.length - 1, Math.floor((x / width) * patches.length))]!;
      const adjusted = x >= width / 2;
      const out = adjusted ? previewAdjust(base, input.adjustment, input.amount) : base;
      if (adjusted) {
        beforeSum += luminance(base);
        afterSum += luminance(out);
        samples++;
      }
      const index = (y * width + x) * 4;
      data[index] = Math.round(Math.min(255, Math.max(0, out.r)));
      data[index + 1] = Math.round(Math.min(255, Math.max(0, out.g)));
      data[index + 2] = Math.round(Math.min(255, Math.max(0, out.b)));
      data[index + 3] = 255;
    }
  }
  const png = await sharp(data, { raw: { width, height, channels: 4 } })
    .png()
    .toBuffer();
  return {
    adjustment: input.adjustment,
    amount: input.amount,
    width,
    height,
    meanBefore: samples ? beforeSum / samples : 0,
    meanAfter: samples ? afterSum / samples : 0,
    previewPngBase64: png.toString('base64'),
  };
}

const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;
interface ProbeResult {
  id: string;
  pass: boolean;
  evidence: string;
}
const result = (id: string, pass: boolean, evidence: string): ProbeResult => ({
  id,
  pass,
  evidence,
});

export function adjustmentsProbe(id: string): ProbeResult {
  switch (id) {
    case 'brightness-contrast': {
      const bright = brightnessContrastValue(100, 10, 0);
      const contrast = brightnessContrastValue(191.25, 0, 50);
      const legacy = brightnessContrastValue(191.25, 0, 50, true);
      const flat = brightnessContrastValue(200, 0, -100, true);
      return result(
        id,
        near(bright, 125.5) && contrast > 191.25 && near(legacy, 223.125) && near(flat, 127.5),
        `brightness +10 → ${bright}, modern contrast lifts 191→${contrast.toFixed(1)}, legacy → ${legacy}, legacy −100 flattens to ${flat}`,
      );
    }
    case 'levels': {
      const mid = levelsValue(128, { inputBlack: 28, inputWhite: 228 });
      const gamma = levelsValue(64, { gamma: 2 });
      const lut = levelsLut({ inputBlack: 10, inputWhite: 245 });
      const bins = histogram([...Array(90).fill(40), ...Array(10).fill(200)]);
      const auto = autoLevelsEndpoints(bins, 5);
      const grey = eyedropperLevels(64, 'grey');
      return result(
        id,
        near(mid, 127.5) &&
          near(gamma, 127.5, 0.6) &&
          lut[10] === 0 &&
          lut[245] === 255 &&
          auto.black === 40 &&
          auto.white === 200 &&
          near(grey.gamma ?? 0, 2, 0.02),
        `midpoint ${mid}, gamma2 lifts 64→${gamma.toFixed(1)}, LUT endpoints ${lut[10]}/${lut[245]}, auto clip ${auto.black}–${auto.white}, grey eyedropper gamma ${grey.gamma}`,
      );
    }
    case 'curves': {
      const lut = curveLut(CURVE_PRESETS['increase-contrast']!);
      const mono = lut.every((value, index) => index === 0 || value >= lut[index - 1]!);
      const negative = evaluateCurve(CURVE_PRESETS.negative!, 30);
      const drawn = smoothDrawCurve(
        [0, 40, 90, 200, 255].map((y, i) => ({ x: i * 64, y })),
        3,
      );
      const simplified = simplifyCurvePoints(
        [
          { x: 0, y: 0 },
          { x: 64, y: 66 },
          { x: 128, y: 140 },
          { x: 192, y: 196 },
          { x: 255, y: 255 },
        ],
        4,
      );
      return result(
        id,
        mono &&
          lut[64]! < 64 &&
          lut[192]! > 192 &&
          near(negative, 225, 0.01) &&
          drawn[2]!.y < 200 &&
          simplified.length === 3,
        `S-curve monotone, 64→${lut[64]}, 192→${lut[192]}, negative 30→${negative}, pencil simplifies to ${simplified.length} points`,
      );
    }
    case 'exposure': {
      const plusOne = exposureValue(64, 1, 0, 1);
      const hdr = exposureValue(200, 1, 0, 1);
      const gamma = exposureValue(64, 0, 0, 2);
      const offset = exposureValue(0, 0, 0.1, 1);
      return result(
        id,
        near(plusOne, 128) && near(hdr, 400) && near(gamma, 127.5, 0.6) && near(offset, 25.5),
        `+1EV doubles 64→${plusOne}, HDR 200→${hdr} unclamped, gamma2 64→${gamma.toFixed(1)}, offset 0.1 → ${offset}`,
      );
    }
    case 'hue-saturation-vibrance': {
      const red = { r: 200, g: 40, b: 60 };
      const shifted = hueSaturation(red, { hue: 120 });
      const ranged = hueSaturation(red, {}, { reds: { hue: 60 } });
      const untouched = hueSaturation({ r: 40, g: 200, b: 60 }, {}, { reds: { hue: 60 } });
      const tinted = colourize({ r: 128, g: 128, b: 128 }, 240, 50, 0);
      const muted = vibrance({ r: 150, g: 120, b: 120 }, 100, 0);
      const grey = vibrance({ r: 128, g: 128, b: 128 }, 100, 0);
      const before = rgbToHsl({ r: 150, g: 120, b: 120 }).s;
      return result(
        id,
        rgbToHsl(shifted).h > 100 &&
          (rgbToHsl(ranged).h - rgbToHsl(red).h + 360) % 360 > 30 &&
          near(rgbToHsl(untouched).h, rgbToHsl({ r: 40, g: 200, b: 60 }).h, 1) &&
          tinted.b > tinted.r &&
          rgbToHsl(muted).s > before &&
          grey.r === grey.g &&
          grey.g === grey.b,
        `master +120° hue, reds range shifts red only, colourize blue-dominant, vibrance s ${before.toFixed(2)}→${rgbToHsl(muted).s.toFixed(2)}, grey stays grey`,
      );
    }
    case 'colour-balance': {
      const mid = { r: 128, g: 128, b: 128 };
      const warm = colourBalance(mid, { midtones: [100, 0, -100] });
      const preserved = colourBalance(mid, {
        midtones: [40, 0, -40],
        preserveLuminosity: true,
      });
      const shadowOnly = colourBalance({ r: 240, g: 240, b: 240 }, { shadows: [100, 0, 0] });
      return result(
        id,
        warm.r > 200 &&
          warm.b < 60 &&
          near(luminance(preserved), luminance(mid), 1) &&
          shadowOnly.r - 240 < 10,
        `midtones warm ${Math.round(warm.r)}/${Math.round(warm.b)}, preserve-luminosity holds ${luminance(preserved).toFixed(1)}, shadows barely touch highlights (+${(shadowOnly.r - 240).toFixed(1)})`,
      );
    }
    case 'black-white-photo-filter': {
      const red = { r: 255, g: 0, b: 0 };
      const defaultMix = blackWhite(red, BLACK_WHITE_PRESETS.default!);
      const redFilter = blackWhite(red, BLACK_WHITE_PRESETS['red-filter']!);
      const grey = blackWhite({ r: 100, g: 100, b: 100 }, BLACK_WHITE_PRESETS.default!);
      const tinted = blackWhite(grey, BLACK_WHITE_PRESETS.default!, {
        colour: { r: 200, g: 160, b: 100 },
        amount: 0.5,
      });
      const warmed = photoFilter({ r: 128, g: 128, b: 128 }, { r: 255, g: 160, b: 60 }, 0.5);
      return result(
        id,
        defaultMix.r === defaultMix.g &&
          redFilter.r > defaultMix.r &&
          near(grey.r, 100) &&
          tinted.r > tinted.b &&
          warmed.r > warmed.b &&
          near(luminance(warmed), 128, 1.5),
        `red mix default ${Math.round(defaultMix.r)} vs red-filter ${Math.round(redFilter.r)}, grey passes ${grey.r}, tint warm, photo filter r>b at held luminance`,
      );
    }
    case 'channel-mixer-selective': {
      const swapped = channelMixer(
        { r: 200, g: 40, b: 60 },
        {
          r: { r: 0, g: 0, b: 100 },
          g: { r: 0, g: 100, b: 0 },
          b: { r: 100, g: 0, b: 0 },
        },
      );
      const mono = channelMixer(
        { r: 200, g: 40, b: 60 },
        {
          r: { r: 50, g: 50, b: 0, constant: 10 },
          g: { r: 0, g: 100, b: 0 },
          b: { r: 0, g: 0, b: 100 },
        },
        true,
      );
      const selective = selectiveColour({ r: 200, g: 40, b: 60 }, 'reds', { c: 100 }, 'absolute');
      const identityCube = [0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 0, 1, 1, 1, 1, 1];
      const looked = colourLookup({ r: 128, g: 64, b: 32 }, 2, identityCube);
      return result(
        id,
        swapped.r === 60 &&
          swapped.b === 200 &&
          mono.r === mono.g &&
          near(mono.r, 145.5, 0.6) &&
          selective.r < 200 &&
          near(looked.r, 128, 1) &&
          near(looked.g, 64, 1),
        `mixer swaps r/b, monochrome+constant ${mono.r.toFixed(1)}, selective +cyan cuts red to ${Math.round(selective.r)}, identity LUT round-trips`,
      );
    }
    case 'invert-posterize-threshold': {
      const inverted = invertRgb({ r: 10, g: 128, b: 255 });
      const posterized = [0, 100, 200, 255].map((value) => posterizeValue(value, 4));
      const mapped = gradientMap({ r: 128, g: 128, b: 128 }, [
        { pos: 0, colour: { r: 0, g: 0, b: 0 } },
        { pos: 1, colour: { r: 255, g: 128, b: 0 } },
      ]);
      const reversed = gradientMap(
        { r: 0, g: 0, b: 0 },
        [
          { pos: 0, colour: { r: 0, g: 0, b: 0 } },
          { pos: 1, colour: { r: 255, g: 255, b: 255 } },
        ],
        true,
      );
      return result(
        id,
        inverted.r === 245 &&
          inverted.b === 0 &&
          posterized[1] === 85 &&
          posterized[2] === 170 &&
          thresholdValue(127, 128) === 0 &&
          thresholdValue(128, 128) === 255 &&
          near(mapped.r, 128, 1) &&
          reversed.r === 255,
        `invert 10→245, posterize4 ${posterized.join('/')}, threshold edge exact, gradient map mid ${Math.round(mapped.r)}, reverse flips black→white`,
      );
    }
    case 'shadows-highlights-hdr': {
      const dark = { r: 30, g: 35, b: 45 };
      const lifted = shadowsHighlights(dark, { shadowsAmount: 100, shadowsTone: 50 });
      const bright = { r: 230, g: 225, b: 220 };
      const pulled = shadowsHighlights(bright, { highlightsAmount: 100, highlightsTone: 50 });
      const compressed = hdrToning({ r: 255, g: 128, b: 0 }, 'highlight-compression');
      const equalized = hdrToning({ r: 200, g: 200, b: 200 }, 'equalize-histogram', {
        equalizeLut: equalizeLut(histogram([...Array(50).fill(50), ...Array(50).fill(200)])),
      });
      const local = hdrToning(dark, 'local-adaptation', {
        strength: 100,
        shadow: 100,
        detail: 50,
      });
      return result(
        id,
        luminance(lifted) > luminance(dark) + 10 &&
          luminance(pulled) < luminance(bright) - 10 &&
          compressed.r < 255 &&
          compressed.r > compressed.g &&
          equalized.r === 255 &&
          luminance(local) > luminance(dark),
        `shadows lift ${luminance(dark).toFixed(0)}→${luminance(lifted).toFixed(0)}, highlights pull ${luminance(bright).toFixed(0)}→${luminance(pulled).toFixed(0)}, compression shoulders 255→${Math.round(compressed.r)}, local adaptation lifts`,
      );
    }
    case 'match-replace-equalize-auto': {
      const source = {
        r: channelStats([90, 110]),
        g: channelStats([90, 110]),
        b: channelStats([90, 110]),
      };
      const target = {
        r: channelStats([140, 160]),
        g: channelStats([90, 110]),
        b: channelStats([40, 60]),
      };
      const matched = matchColour({ r: 100, g: 100, b: 100 }, source, target);
      const faded = matchColour({ r: 100, g: 100, b: 100 }, source, target, { fade: 100 });
      const replaced = replaceColour({ r: 200, g: 40, b: 60 }, { r: 200, g: 40, b: 60 }, 50, {
        hue: 120,
      });
      const far = replaceColour({ r: 40, g: 200, b: 60 }, { r: 200, g: 40, b: 60 }, 10, {
        hue: 120,
      });
      const bins = {
        r: histogram([...Array(90).fill(40), ...Array(10).fill(200)]),
        g: histogram([...Array(90).fill(80), ...Array(10).fill(160)]),
        b: histogram([...Array(90).fill(40), ...Array(10).fill(200)]),
      };
      const tone = autoAdjust(bins, 'tone', 5);
      const contrast = autoAdjust(bins, 'contrast', 5);
      const colour = autoAdjust(bins, 'colour', 5);
      const varied = variationsStep({ r: 100, g: 100, b: 100 }, 'more-red');
      const desat = desaturate({ r: 200, g: 40, b: 60 });
      return result(
        id,
        near(matched.r, 150, 1) &&
          near(matched.b, 50, 1) &&
          near(faded.r, 100) &&
          rgbToHsl(replaced).h > 100 &&
          near(far.g, 200) &&
          tone.r.inputBlack === 40 &&
          tone.g.inputBlack === 80 &&
          contrast.r.inputBlack === contrast.g.inputBlack &&
          colour.r.gamma !== undefined &&
          varied.r === 118 &&
          near(desat.r, 120),
        `match 100→${Math.round(matched.r)}/${Math.round(matched.b)}, fade holds, replace hits target only, auto tone per-channel vs contrast uniform, colour gamma ${colour.r.gamma}, variations +18, desaturate lightness ${desat.r}`,
      );
    }
    case 'apply-image-calculations': {
      const base = { r: 100, g: 100, b: 100 };
      const multiplied = applyImage(base, { r: 128, g: 128, b: 128 }, { blend: 'multiply' });
      const masked = applyImage(base, { r: 255, g: 255, b: 255 }, { mask: 0 });
      const channel = applyImage(base, { r: 200, g: 40, b: 60 }, { channel: 'r', invert: true });
      const preserved = applyImage(
        base,
        { r: 255, g: 255, b: 255 },
        {
          preserveTransparency: true,
          baseAlpha: 0.4,
        },
      );
      const clippedOut = adjustmentLayerMix(
        base,
        { r: 255, g: 255, b: 255 },
        {
          clipped: true,
          clipAlpha: 0,
        },
      );
      const halfMask = adjustmentLayerMix(base, { r: 200, g: 200, b: 200 }, { maskValue: 128 });
      return result(
        id,
        near(multiplied.rgb.r, 50.2, 0.5) &&
          masked.rgb.r === 100 &&
          channel.rgb.r === 55 &&
          near(preserved.alpha, 0.4) &&
          clippedOut.r === 100 &&
          near(halfMask.r, 150.2, 0.5) &&
          CALCULATIONS_RESULTS.length === 3,
        `multiply 100×128→${multiplied.rgb.r.toFixed(1)}, mask 0 blocks, red-channel invert → ${channel.rgb.r}, transparency preserved α=${preserved.alpha}, clip α=0 blocks, half mask → ${halfMask.r.toFixed(1)}`,
      );
    }
    default:
      throw new Error(`unknown adjustments case: ${id}`);
  }
}

export function verifyAdjustments() {
  const results = ADJUSTMENTS_CASES.map((entry) => adjustmentsProbe(entry.id));
  return {
    total: results.length,
    passed: results.filter((r) => r.pass).length,
    results,
  };
}
