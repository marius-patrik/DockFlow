import sharp from 'sharp';
import {
  aiGenerativeExpand,
  aiGenerativeFill,
  aiRemoveBackground,
  aiSelect,
  aiSkyReplace,
  aiUpscale,
  embedCredentials,
  extractCredentials,
  generativePixels,
  maskCoverage,
  neuralFilterRaw,
  promptGuardrail,
  provenanceManifest,
  recordProvenance,
  segmentMask,
  verifyProvenance,
} from '../../packages/server/src/image-ai';
import {
  assignProfile,
  cmykToRgb,
  colorReadout,
  convertColorMode,
  convertPixelProfile,
  convertToProfile,
  exportPdf,
  histogram,
  labToRgb,
  proofPreview,
  rgbToCmyk,
  rgbToLab,
  runAction,
  saveForWeb,
  separations,
} from '../../packages/server/src/image-color';
import {
  addLayerMask,
  adjustLayer,
  adjustmentLayer,
  applyAdjustmentPixel,
  applyBrushStroke,
  applyLayerMask,
  convertToSmartObject,
  createDocument,
  cropDocument,
  duplicateLayer,
  exportImage,
  exportPng,
  fillLayer,
  fillLayerFromParams,
  gradientFill,
  importImage,
  mergeLayers,
  openPsd,
  resizeCanvas,
  resizeImage,
  rotateDocument,
  sampleColor,
  savePsd,
  selectionMask,
  transformLayer,
  trimDocument,
} from '../../packages/server/src/image-core';
import {
  applyFilterToLayer,
  applyRetouchStroke,
  contentAwareFillLayer,
  patchLayer,
} from '../../packages/server/src/image-filters';
import {
  focusStackLayers,
  mergeHdrLayers,
  photomergeLayers,
  stackStatisticsLayers,
} from '../../packages/server/src/image-merge';
import { developLayer, developRaw, whiteBalanceGains } from '../../packages/server/src/image-raw';
import {
  BUILTIN_RAW_PRESETS,
  clippingStats,
  parseXmpSettings,
  settingsToXmp,
} from '../../packages/server/src/image-raw-presets';
import {
  applyCaps,
  listFonts,
  measureText,
  renderFrameLayer,
  renderPathLayer,
  renderShapeLayer,
  renderTextLayer,
  selectionToPath,
  shapePathData,
  wrapParagraph,
} from '../../packages/server/src/image-type-shape';

const assert = (cond: unknown, msg: string) => {
  if (!cond) throw new Error(msg);
};
const doc = await createDocument('Smoke', 64, 48);
assert(doc.layers.length === 2, 'create layers');
doc.layers[1] = await applyBrushStroke(doc.layers[1]!, doc, {
  points: [
    { x: 10, y: 10 },
    { x: 50, y: 30 },
  ],
  size: 12,
  hardness: 0.5,
  color: { r: 255, g: 0, b: 0 },
  opacity: 1,
});
const png = await exportPng(doc);
const meta = await sharp(png).metadata();
assert(meta.width === 64 && meta.height === 48, 'export png size');
const { data } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
let red = 0;
for (let i = 0; i < data.length; i += 4) if (data[i]! > 200 && data[i + 1]! < 80) red++;
assert(red > 50, `brush painted red pixels (${red})`);
const psd = await savePsd(doc);
assert(psd.subarray(0, 4).toString() === '8BPS', 'psd signature');
const reopened = await openPsd('Smoke.psd', psd);
assert(reopened.width === 64 && reopened.layers.length === 2, 'psd roundtrip layers');
assert(reopened.layers[1]!.name === 'Layer 1', 'psd layer name');
const imported = await importImage('x.png', png);
assert(imported.width === 64 && imported.layers.length === 2, 'import image');
// Slice 2: selection-constrained fill, gradient, mask, sample, geometry, adjust, export
const d2 = await createDocument('Slice2', 40, 30, { background: 'transparent', resolution: 300 });
assert(d2.resolution === 300, 'resolution');
d2.selection = { kind: 'rect', x: 5, y: 5, width: 10, height: 10 };
d2.layers[1] = await fillLayer(d2.layers[1]!, d2, { r: 0, g: 0, b: 255 }, 1);
const inside = await sampleColor(d2, 10, 10, 1);
const outside = await sampleColor(d2, 30, 25, 1);
assert(
  inside.b > 200 && outside.a === 0,
  `selection fill inside=${inside.hex} outside a=${outside.a}`,
);
d2.selection = null;
d2.layers[1] = await gradientFill(d2.layers[1]!, d2, {
  from: { x: 0, y: 0 },
  to: { x: 40, y: 0 },
  colorA: { r: 255, g: 0, b: 0 },
  colorB: { r: 0, g: 255, b: 0 },
  style: 'linear',
  opacity: 1,
});
const left = await sampleColor(d2, 1, 15, 1);
const right = await sampleColor(d2, 38, 15, 1);
assert(left.r > right.r && right.g > left.g, 'gradient direction');
d2.layers[1] = await addLayerMask(d2.layers[1]!, d2, 'hide');
assert((await sampleColor(d2, 10, 15, 1)).a === 0, 'hide mask');
d2.layers[1] = await applyLayerMask(d2.layers[1]!);
assert(!d2.layers[1]!.maskPngBase64, 'mask applied+removed');
const dup = duplicateLayer(d2.layers[1]!);
assert(dup.id !== d2.layers[1]!.id && dup.name.endsWith('copy'), 'duplicate layer');
const merged = await mergeLayers(d2, d2.layers, 'Merged');
assert(merged.name === 'Merged', 'merge layers');
const cropped = await cropDocument(d2, 5, 5, 20, 10);
assert(cropped.width === 20 && cropped.height === 10, 'crop');
const resized = await resizeImage(d2, 80, 60);
assert(resized.width === 80 && resized.layers[0]!.pngBase64.length > 0, 'resize image');
const canvased = await resizeCanvas(d2, 60, 50, 'center');
assert(canvased.width === 60 && canvased.height === 50, 'resize canvas');
const rotated = await rotateDocument(d2, 'cw');
assert(rotated.width === 30 && rotated.height === 40, 'rotate cw swaps dims');
let d3 = await createDocument('Trim', 50, 50, { background: 'transparent' });
d3.selection = { kind: 'rect', x: 10, y: 12, width: 8, height: 6 };
d3.layers[1] = await fillLayer(d3.layers[1]!, d3, { r: 255, g: 0, b: 0 }, 1);
d3 = await trimDocument(d3);
assert(d3.width === 8 && d3.height === 6, `trim ${d3.width}x${d3.height}`);
const inverted = await adjustLayer(
  { ...d3.layers[1]! },
  { ...d3, selection: null },
  { invert: true },
);
const invSample = await sampleColor({ ...d3, layers: [inverted] }, 4, 3, 1);
assert(invSample.g > 200 && invSample.r < 80, `invert red->cyan ${invSample.hex}`);
for (const format of ['jpeg', 'webp', 'tiff', 'gif', 'avif', 'png'] as const) {
  const buf = await exportImage(d2, format, 80, 0.5);
  const m = await sharp(buf).metadata();
  assert(m.width === 20 && m.height === 15, `export ${format} scaled ${m.width}x${m.height}`);
}

// Slice 3: adjustment/fill layers, clipping, styles, blend modes, transform, smart
const d4 = await createDocument('Slice3', 40, 40, { background: 'white' });
d4.selection = { kind: 'rect', x: 10, y: 10, width: 20, height: 20 };
d4.layers[1] = await fillLayer(d4.layers[1]!, d4, { r: 200, g: 100, b: 50 }, 1);
d4.selection = null;
const before = await sampleColor(d4, 20, 20, 1);
d4.layers.push(await adjustmentLayer(d4, 'invert', {}));
const afterInvert = await sampleColor(d4, 20, 20, 1);
assert(afterInvert.r === 255 - before.r, `adjustment invert ${before.hex}->${afterInvert.hex}`);
d4.layers.pop();
assert((await sampleColor(d4, 20, 20, 1)).r === before.r, 'adjustment non-destructive');
const levels = applyAdjustmentPixel('levels', { inputBlack: 100, inputWhite: 200 }, 150, 100, 200);
assert(levels[0] > 120 && levels[0] < 135 && levels[1] === 0 && levels[2] === 255, 'levels');
const curves = applyAdjustmentPixel(
  'curves',
  {
    curvePoints: [
      { x: 0, y: 0 },
      { x: 128, y: 200 },
      { x: 255, y: 255 },
    ],
  },
  128,
  64,
  255,
);
assert(curves[0] === 200 && curves[2] === 255, 'curves');
assert(
  applyAdjustmentPixel('threshold', { threshold: 128 }, 200, 200, 200)[0] === 255,
  'threshold',
);
assert(applyAdjustmentPixel('posterize', { levels: 2 }, 200, 40, 128)[0] === 255, 'posterize');
// Fill layer + clipping: blue fill clipped to red square only
const fill = await fillLayerFromParams(d4, { type: 'solid', color: { r: 0, g: 0, b: 255 } });
fill.clipped = true;
d4.layers.push(fill);
assert((await sampleColor(d4, 20, 20, 1)).b > 200, 'clipped fill inside base');
assert((await sampleColor(d4, 2, 2, 1)).r > 200, 'clipped fill outside base stays white');
d4.layers.pop();
// Gradient fill layer
d4.layers.push(
  await fillLayerFromParams(d4, {
    type: 'gradient',
    color: { r: 0, g: 0, b: 0 },
    colorB: { r: 255, g: 255, b: 255 },
    angle: 0,
  }),
);
assert(
  (await sampleColor(d4, 1, 20, 1)).r < (await sampleColor(d4, 38, 20, 1)).r,
  'gradient fill layer',
);
d4.layers.pop();
// Blend mode difference of white over colour inverts
const diffLayer = await fillLayerFromParams(d4, {
  type: 'solid',
  color: { r: 255, g: 255, b: 255 },
});
diffLayer.blendMode = 'difference';
d4.layers.push(diffLayer);
assert((await sampleColor(d4, 20, 20, 1)).r === 255 - before.r, 'difference blend');
d4.layers.pop();
// Layer styles: drop shadow + stroke + colour overlay, fill opacity excludes styles
d4.layers[1]!.styles = {
  dropShadow: {
    enabled: true,
    color: { r: 0, g: 0, b: 0 },
    opacity: 1,
    angle: 135,
    distance: 6,
    size: 2,
  },
  stroke: {
    enabled: true,
    color: { r: 0, g: 255, b: 0 },
    opacity: 1,
    size: 2,
    position: 'outside',
  },
};
const shadowPx = await sampleColor(d4, 32, 32, 1);
assert(shadowPx.r < 120, `drop shadow darkens ${shadowPx.hex}`);
const strokePx = await sampleColor(d4, 8, 20, 1);
assert(strokePx.g > 150, `stroke outside ${strokePx.hex}`);
d4.layers[1]!.fillOpacity = 0;
const fillZero = await sampleColor(d4, 20, 20, 1);
assert(fillZero.r < 80, `fill opacity 0 drops fill, shadow style remains ${fillZero.hex}`);
d4.layers[1]!.fillOpacity = 1;
d4.layers[1]!.styles = undefined;
// Transform layer: translate square right
const moved = await transformLayer(d4.layers[1]!, d4, { dx: 5, dy: 0 });
const d5 = { ...d4, layers: [d4.layers[0]!, moved] };
assert((await sampleColor(d5, 33, 20, 1)).r > 150, 'transform translate into new area');
assert(
  (await sampleColor(d5, 12, 20, 1)).r > 200 && (await sampleColor(d5, 12, 20, 1)).g > 200,
  'transform vacates old area',
);
const scaled = await transformLayer(d4.layers[1]!, d4, { scaleX: 0.5, scaleY: 0.5 });
assert(scaled.pngBase64.length > 0, 'transform scale');
// Smart object
const smart = convertToSmartObject(d4.layers[1]!);
assert(
  smart.kind === 'smart' && smart.smartSourcePngBase64 === d4.layers[1]!.pngBase64,
  'smart object',
);
// Slice 4: retouch + filters + smart filters + content-aware fill
const d6 = await createDocument('Slice4', 60, 40, { background: 'white' });
// Paint a red block left, blue block right on layer 1.
d6.selection = { kind: 'rect', x: 5, y: 10, width: 20, height: 20 };
d6.layers[1] = await fillLayer(d6.layers[1]!, d6, { r: 255, g: 0, b: 0 }, 1);
d6.selection = { kind: 'rect', x: 35, y: 10, width: 20, height: 20 };
d6.layers[1] = await fillLayer(d6.layers[1]!, d6, { r: 0, g: 0, b: 255 }, 1);
d6.selection = null;
// Clone stamp: copy red over blue centre.
const cloned = await applyRetouchStroke(d6.layers[1]!, {
  tool: 'clone',
  points: [{ x: 45, y: 20 }],
  size: 10,
  hardness: 1,
  strength: 1,
  source: { x: 15, y: 20 },
});
assert(
  (await sampleColor({ ...d6, layers: [d6.layers[0]!, cloned] }, 45, 20, 1)).r > 200,
  'clone stamp copies source',
);
// Dodge lightens, burn darkens, sponge desaturates.
const dodged = await applyRetouchStroke(d6.layers[1]!, {
  tool: 'dodge',
  points: [{ x: 45, y: 20 }],
  size: 12,
  hardness: 1,
  strength: 1,
  range: 'midtones',
});
assert(
  (await sampleColor({ ...d6, layers: [d6.layers[0]!, dodged] }, 45, 20, 1)).b >= 255 &&
    (await sampleColor({ ...d6, layers: [d6.layers[0]!, dodged] }, 45, 20, 1)).r > 0,
  'dodge lightens blue toward white',
);
const sponged = await applyRetouchStroke(d6.layers[1]!, {
  tool: 'sponge-desaturate',
  points: [{ x: 15, y: 20 }],
  size: 12,
  hardness: 1,
  strength: 1,
});
const spongePx = await sampleColor({ ...d6, layers: [d6.layers[0]!, sponged] }, 15, 20, 1);
assert(spongePx.r < 255 && spongePx.g > 20, `sponge desaturates ${spongePx.hex}`);
// Filters: gaussian blur bleeds red past the block edge; noise is seeded;
// mosaic averages cells; offset wraps; invert-like solarize flips brights.
const blurred = await applyFilterToLayer(d6.layers[1]!, 'gaussian-blur', { radius: 4 });
const bleed = await sampleColor({ ...d6, layers: [blurred] }, 27, 20, 1, blurred.id);
assert(bleed.r > 10 && bleed.r < 250, `gaussian blur bleed ${bleed.hex}`);
const noiseA = await applyFilterToLayer(d6.layers[1]!, 'add-noise', {
  amount: 0.5,
  seed: 42,
  monochromatic: true,
});
const noiseB = await applyFilterToLayer(d6.layers[1]!, 'add-noise', {
  amount: 0.5,
  seed: 42,
  monochromatic: true,
});
assert(noiseA.pngBase64 === noiseB.pngBase64, 'seeded noise deterministic');
const mosaicked = await applyFilterToLayer(d6.layers[1]!, 'mosaic', { cellSize: 10 });
assert(mosaicked.pngBase64 !== d6.layers[1]!.pngBase64, 'mosaic changes pixels');
const offset = await applyFilterToLayer(d6.layers[1]!, 'offset', {
  offsetX: 30,
  offsetY: 0,
  wrap: 'wrap',
});
assert(
  (await sampleColor({ ...d6, layers: [d6.layers[0]!, offset] }, 45, 20, 1)).r > 200,
  'offset wrap moves red block right',
);
for (const filter of [
  'unsharp-mask',
  'median',
  'emboss',
  'find-edges',
  'twirl',
  'pinch',
  'clouds',
  'high-pass',
  'motion-blur',
  'surface-blur',
] as const) {
  const out = await applyFilterToLayer(d6.layers[1]!, filter, { radius: 3, amount: 1, seed: 7 });
  assert(out.pngBase64.length > 0, `filter ${filter} runs`);
}
// Selection-aware filter: blur only inside selection, outside untouched.
d6.selection = { kind: 'rect', x: 0, y: 0, width: 30, height: 40 };
const maskedBlur = await applyFilterToLayer(
  d6.layers[1]!,
  'gaussian-blur',
  { radius: 6 },
  selectionMask(d6),
);
const outsidePx = await sampleColor({ ...d6, layers: [d6.layers[0]!, maskedBlur] }, 45, 20, 1);
assert(outsidePx.b === 255 && outsidePx.r === 0, `selection mask confines filter ${outsidePx.hex}`);
d6.selection = null;
// Content-aware fill removes the red block into white surroundings.
d6.selection = { kind: 'rect', x: 5, y: 10, width: 20, height: 20 };
const cafMask = selectionMask(d6)!;
const caf = await contentAwareFillLayer(d6.layers[1]!, cafMask);
const cafPx = await sampleColor({ ...d6, layers: [d6.layers[0]!, caf] }, 15, 20, 1);
assert(cafPx.r > 200 && cafPx.g > 200, `content-aware fill inpaints ${cafPx.hex}`);
// Patch from blue source over red selection.
const patched = await patchLayer(d6.layers[1]!, cafMask, { x: 30, y: 0 }, true);
const patchPx = await sampleColor({ ...d6, layers: [d6.layers[0]!, patched] }, 15, 20, 1);
assert(patchPx.b > patchPx.r, `patch copies source ${patchPx.hex}`);
d6.selection = null;
// Smart filters: non-destructive stack in composite, disable restores.
const smartFiltered = {
  ...convertToSmartObject(d6.layers[1]!),
  smartFilters: [
    {
      id: 'f1',
      filter: 'solarize' as const,
      params: { threshold: 128 },
      enabled: true,
      opacity: 1,
    },
  ],
};
const solarPx = await sampleColor({ ...d6, layers: [d6.layers[0]!, smartFiltered] }, 15, 20, 1);
assert(solarPx.r === 0 && solarPx.g === 0, `smart filter solarize ${solarPx.hex}`);
smartFiltered.smartFilters[0]!.enabled = false;
const restoredPx = await sampleColor({ ...d6, layers: [d6.layers[0]!, smartFiltered] }, 15, 20, 1);
assert(restoredPx.r === 255 && restoredPx.g === 0, 'disabling smart filter restores pixels');
// Liquify forward warp shifts content along stroke direction.
const liquified = await applyRetouchStroke(d6.layers[1]!, {
  tool: 'liquify-forward',
  points: [
    { x: 20, y: 20 },
    { x: 32, y: 20 },
  ],
  size: 20,
  hardness: 0.5,
  strength: 1,
});
assert(liquified.pngBase64 !== d6.layers[1]!.pngBase64, 'liquify warp changes pixels');
// Slice 5: colour + print.
const readout = colorReadout(255, 0, 0);
assert(readout.hex === '#ff0000' && readout.cmyk.m === 100 && readout.cmyk.k === 0, 'readout red');
const labRound = labToRgb(...rgbToLab(30, 120, 200));
assert(
  Math.abs(labRound[0] - 30) <= 2 &&
    Math.abs(labRound[1] - 120) <= 2 &&
    Math.abs(labRound[2] - 200) <= 2,
  `lab roundtrip ${labRound}`,
);
const cmykRound = cmykToRgb(...rgbToCmyk(30, 120, 200));
assert(Math.abs(cmykRound[2] - 200) <= 2, `cmyk roundtrip ${cmykRound}`);
const inkLimited = rgbToCmyk(0, 0, 0, 0.5, 1.2);
assert(inkLimited.reduce((s, v) => s + v, 0) <= 1.2001, 'ink limit caps total');
const d7 = await createDocument('Slice5', 40, 30, {
  background: 'color',
  backgroundColor: { r: 200, g: 40, b: 90 },
});
const gray = await convertColorMode(d7, 'grayscale');
assert(gray.colorMode === 'grayscale' && gray.layers.length === 1, 'grayscale flattens');
const grayPx = await sampleColor(gray, 5, 5, 1);
assert(grayPx.r === grayPx.g && grayPx.g === grayPx.b, `grayscale pixel ${grayPx.hex}`);
const indexed = await convertColorMode(d7, 'indexed', { colors: 8, dither: 'diffusion' });
assert(indexed.indexedPalette && indexed.indexedPalette.length <= 8, 'indexed palette');
const bitmap = await convertColorMode(d7, 'bitmap', { method: 'halftone' });
const bmpPx = await sampleColor(bitmap, 5, 5, 1);
assert([0, 255].includes(bmpPx.r), `bitmap is 1-bit ${bmpPx.hex}`);
const duotone = await convertColorMode(d7, 'duotone', {
  inks: [{ color: { r: 0, g: 0, b: 0 } }, { color: { r: 0, g: 80, b: 160 }, gamma: 1.5 }],
});
assert(duotone.duotoneInks?.length === 2, 'duotone inks stored');
const cmykDoc = await convertColorMode(d7, 'cmyk', { flatten: false });
assert(cmykDoc.colorMode === 'cmyk' && cmykDoc.layers.length === 2, 'cmyk keeps layers');
// Working-space conversion: sRGB red -> Adobe RGB is a different encoding,
// converting back restores it; assign changes no pixels.
const adobeRed = convertPixelProfile(255, 0, 0, 'srgb', 'adobe-rgb');
assert(adobeRed[0] < 255 && adobeRed[0] > 180, `adobe encoding of srgb red ${adobeRed}`);
const backRed = convertPixelProfile(...adobeRed, 'adobe-rgb', 'srgb');
assert(backRed[0] > 245 && backRed[1] < 12, `profile roundtrip ${backRed}`);
const assigned = assignProfile(d7, 'display-p3');
assert(
  assigned.profile === 'display-p3' && assigned.layers[0]!.pngBase64 === d7.layers[0]!.pngBase64,
  'assign no pixel change',
);
const converted = await convertToProfile(d7, 'adobe-rgb');
assert(
  converted.profile === 'adobe-rgb' && converted.layers[0]!.pngBase64 !== d7.layers[0]!.pngBase64,
  'convert changes encoding',
);
const proof = await proofPreview(d7, {
  simulate: 'cmyk',
  intent: 'relative',
  simulatePaper: true,
  simulateBlackInk: true,
  gamutWarning: true,
});
assert(proof.pngBase64.length > 0 && proof.maxInkPct > 0, 'proof preview + ink stats');
const hist = await histogram(d7);
assert(hist.pixels === 1200 && hist.bins.r[200] === 1200, `histogram ${hist.pixels}`);
const seps = await separations(d7, 200);
assert(seps.plates.length === 4 && seps.plates[3]!.coveragePct > 0, 'separations plates');
const web = await saveForWeb(d7, { format: 'jpeg', quality: 70, width: 20 });
assert(web.width === 20 && web.bytes > 0 && web.buffer[0] === 0xff, 'save for web jpeg');
const webPng = await saveForWeb(d7, { format: 'png', colors: 16 });
assert(webPng.buffer.subarray(1, 4).toString() === 'PNG', 'save for web indexed png');
const pdf = await exportPdf(d7, { marks: true, outputIntent: 'FOGRA39' });
assert(pdf.subarray(0, 4).toString() === '%PDF', 'print pdf');
const acted = await runAction(d7, [
  { kind: 'adjust', invert: true },
  { kind: 'resize', width: 20, height: 15 },
  { kind: 'flatten' },
]);
assert(acted.width === 20 && acted.layers.length === 1, 'action steps run');
const actedPx = await sampleColor(acted, 5, 5, 1);
assert(actedPx.r < 80 && actedPx.g > 180, `action invert applied ${actedPx.hex}`);

// --- Slice 6: type + shapes + paths + frames ---
const d8 = await createDocument('TypeShape', 200, 160, { background: 'white' });
const fonts = listFonts();
assert(fonts.length > 0, 'server fonts listed');
const family = fonts[0]!.family;
const wHello = await measureText('Hello', family, 32);
const wHelloWorld = await measureText('Hello World', family, 32);
assert(wHello > 40 && wHelloWorld > wHello, `shaped measure ${wHello} ${wHelloWorld}`);
assert(applyCaps('hello world', 'title') === 'Hello World', 'title caps');
const wrapped = await wrapParagraph({
  text: 'one two three four five six seven eight',
  x: 0,
  y: 0,
  boxWidth: 90,
  fontFamily: family,
  fontSize: 20,
  color: { r: 0, g: 0, b: 0 },
});
assert(wrapped.lines.length >= 3, `paragraph wrap ${wrapped.lines.length}`);
const textLayer = await renderTextLayer(d8, {
  text: 'Dockflow',
  x: 10,
  y: 10,
  fontFamily: family,
  fontSize: 36,
  color: { r: 200, g: 0, b: 0 },
  bold: true,
});
d8.layers.push({
  id: 't1',
  name: 'Type',
  visible: true,
  opacity: 1,
  blendMode: 'normal',
  kind: 'text',
  pngBase64: textLayer.pngBase64,
});
const typePx = await sampleColor(d8, 15, 30, 5);
assert(typePx.r > 120, `type rendered red-ish ${typePx.hex}`);
const warped = await renderTextLayer(d8, {
  text: 'Arc warp',
  x: 10,
  y: 80,
  boxWidth: 180,
  fontFamily: family,
  fontSize: 28,
  color: { r: 0, g: 0, b: 200 },
  warp: { style: 'arc', bend: 60 },
});
assert(warped.pngBase64 !== textLayer.pngBase64, 'arc warp renders differently');
const star = await renderShapeLayer(d8, {
  shape: 'star',
  x: 120,
  y: 80,
  width: 60,
  height: 60,
  points: 5,
  innerRadius: 0.5,
  fill: { type: 'solid', color: { r: 0, g: 180, b: 0 } },
  stroke: { color: { r: 0, g: 0, b: 0 }, width: 3, align: 'inside' },
});
d8.layers.push({
  id: 's1',
  name: 'Star',
  visible: true,
  opacity: 1,
  blendMode: 'normal',
  kind: 'shape',
  pngBase64: star,
});
const starPx = await sampleColor(d8, 150, 110, 3);
assert(starPx.g > 100, `shape fill rendered ${starPx.hex}`);
assert(
  shapePathData({ shape: 'polygon', x: 0, y: 0, width: 10, height: 10, sides: 6 }).includes('Z'),
  'polygon path',
);
const frameEmpty = await renderFrameLayer(d8, {
  shape: 'ellipse',
  x: 10,
  y: 90,
  width: 50,
  height: 50,
});
assert(frameEmpty.length > 0, 'empty frame placeholder');
const placed = await renderFrameLayer(d8, {
  shape: 'rect',
  x: 10,
  y: 90,
  width: 40,
  height: 40,
  fit: 'cover',
  imagePngBase64: (await exportPng(d8)).toString('base64'),
});
assert(placed.length > 0 && placed !== frameEmpty, 'frame placed image clipped');
d8.selection = { kind: 'ellipse', x: 20, y: 20, width: 80, height: 60 };
const workPath = selectionToPath(d8);
assert(
  workPath && workPath.points.length === 4 && workPath.points[0]!.outX !== undefined,
  'selection to bezier path',
);
const stroked = await renderPathLayer(d8, workPath!, {
  stroke: { color: { r: 255, g: 128, b: 0 }, width: 4 },
});
assert(stroked.length > 0, 'path stroked');

// Slice 7: Camera Raw develop + HDR / panorama / focus-stack merges.
const rawDoc = await createDocument('raw', 64, 64, {
  background: 'color',
  backgroundColor: { r: 90, g: 110, b: 140 },
});
const rawLayer = rawDoc.layers[0]!;
const brighter = await developLayer(rawDoc, rawLayer, { exposure: 1 });
assert(brighter.rawSourcePngBase64 === rawLayer.pngBase64, 'raw source kept non-destructively');
rawDoc.layers[0] = brighter;
const brightPx = await sampleColor(rawDoc, 32, 32, 1);
assert(brightPx.r > 150, `exposure +1EV brightens ${brightPx.hex}`);
// Re-develop from source, not from the developed pixels: exposure 0 restores.
const restored = await developLayer(rawDoc, brighter, { exposure: 0 });
rawDoc.layers[0] = restored;
const rawRestoredPx = await sampleColor(rawDoc, 32, 32, 1);
assert(Math.abs(rawRestoredPx.r - 90) <= 2, `re-develop from source ${rawRestoredPx.hex}`);
const [warmR, , warmB] = whiteBalanceGains(7500, 0);
assert(warmR > warmB, 'shade white balance warms');
const mono = developRaw(Buffer.from([200, 40, 40, 255]), 1, 1, { profile: 'monochrome' });
assert(
  Math.abs(mono[0]! - mono[1]!) <= 2 && Math.abs(mono[1]! - mono[2]!) <= 2,
  'monochrome profile',
);
const curved = developRaw(Buffer.from([128, 128, 128, 255]), 1, 1, {
  curvePoints: [
    { x: 0, y: 0 },
    { x: 128, y: 200 },
    { x: 255, y: 255 },
  ],
});
assert(curved[0]! > 180, `point curve lifts midtone ${curved[0]}`);
const mixer = developRaw(Buffer.from([220, 30, 30, 255]), 1, 1, {
  colorMixer: { red: { saturation: -100 } },
});
assert(mixer[0]! < 220 && mixer[1]! > 30, 'colour mixer desaturates reds');
const graded = developRaw(Buffer.from([40, 40, 40, 255]), 1, 1, {
  grading: { shadows: { hue: 220, saturation: 80 } },
});
assert(graded[2]! > graded[0]!, 'colour grading tints shadows blue');
// Local radial mask brightens centre only.
const maskDoc = await createDocument('mask', 64, 64, {
  background: 'color',
  backgroundColor: { r: 80, g: 80, b: 80 },
});
maskDoc.layers[0] = await developLayer(maskDoc, maskDoc.layers[0]!, {}, [
  {
    kind: 'radial',
    x0: 32,
    y0: 32,
    radiusX: 16,
    radiusY: 16,
    feather: 20,
    settings: { exposure: 1.5 },
  },
]);
const centrePx = await sampleColor(maskDoc, 32, 32, 1);
const cornerPx = await sampleColor(maskDoc, 2, 2, 1);
assert(centrePx.r > 140 && cornerPx.r < 95, `radial mask local ${centrePx.hex} vs ${cornerPx.hex}`);
const grainA = developRaw(Buffer.alloc(64 * 64 * 4, 128), 64, 64, {
  effects: { grainAmount: 60 },
  seed: 3,
});
const grainB = developRaw(Buffer.alloc(64 * 64 * 4, 128), 64, 64, {
  effects: { grainAmount: 60 },
  seed: 3,
});
assert(grainA.equals(grainB) && grainA[0] !== 128, 'grain deterministic');
const clip = clippingStats(Buffer.from([0, 0, 0, 255, 255, 255, 255, 255, 128, 128, 128, 255]));
assert(clip.shadowClippedPct > 30 && clip.highlightClippedPct > 30, 'clipping indicators');
assert(BUILTIN_RAW_PRESETS.length >= 8, 'builtin raw presets');
const xmp = settingsToXmp({
  exposure: 0.7,
  temperature: 6500,
  whiteBalance: 'custom',
  clarity: 25,
});
const parsedXmp = parseXmpSettings(xmp);
assert(
  parsedXmp.exposure === 0.7 && parsedXmp.temperature === 6500 && parsedXmp.clarity === 25,
  'xmp sidecar round-trip',
);
// HDR: dark + bright brackets merge to a mid result with dynamic range.
const bracket = async (v: number) => {
  const d = await createDocument(`bracket-${v}`, 32, 32, {
    background: 'color',
    backgroundColor: { r: v, g: v, b: v },
  });
  return d.layers[0]!;
};
const hdr = await mergeHdrLayers([await bracket(30), await bracket(110), await bracket(220)], {
  exposuresEv: [-2, 0, 2],
});
assert(hdr.pngBase64.length > 0 && hdr.dynamicRangeEv > 0, 'hdr merge radiance');
// Panorama: two overlapping halves stitch wider than one frame.
const panoFrame = async (offset: number) => {
  const data = Buffer.alloc(64 * 32 * 4);
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 64; x++) {
      const i = (y * 64 + x) * 4;
      const v = ((x + offset) * 4 + y * 2) % 256;
      data[i] = v;
      data[i + 1] = (v * 2) % 256;
      data[i + 2] = 255 - v;
      data[i + 3] = 255;
    }
  const png = await sharp(data, { raw: { width: 64, height: 32, channels: 4 } })
    .png()
    .toBuffer();
  return {
    id: `pano-${offset}`,
    name: 'frame',
    visible: true,
    opacity: 1,
    blendMode: 'normal' as const,
    pngBase64: png.toString('base64'),
  };
};
const pano = await photomergeLayers([await panoFrame(0), await panoFrame(32)], {
  contentAwareFill: true,
});
assert(pano.width > 64 && pano.width <= 128 && pano.height >= 32, `photomerge width ${pano.width}`);
const collage = await photomergeLayers([await panoFrame(0), await panoFrame(32)], {
  layout: 'collage',
});
assert(collage.width === 128, 'photomerge collage layout');
// Focus stack + stack statistics over a sharp and a flat layer.
const sharpLayer = await panoFrame(0);
const flatDoc = await createDocument('flat', 64, 32, {
  background: 'color',
  backgroundColor: { r: 128, g: 128, b: 128 },
});
const stacked = await focusStackLayers([sharpLayer, flatDoc.layers[0]!]);
assert(stacked.pngBase64.length > 0, 'focus stack blend');
const median = await stackStatisticsLayers([sharpLayer, flatDoc.layers[0]!, sharpLayer], 'median');
assert(median.pngBase64.length > 0, 'stack statistics median');

// Slice 8 AI: segmentation, sky, neural filters, generative, provenance.
// Scene: blue sky top half, green ground, red subject block centre, skin patch.
const aiDoc = await createDocument('ai', 64, 64, { background: 'transparent' });
{
  const data = Buffer.alloc(64 * 64 * 4);
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const i = (y * 64 + x) * 4;
      const subject = x >= 24 && x < 40 && y >= 24 && y < 48;
      const skin = x >= 28 && x < 36 && y >= 26 && y < 34;
      const [r, g, b] = skin
        ? [232, 180, 150]
        : subject
          ? [210, 40, 40]
          : y < 32
            ? [70, 140, 220]
            : [60, 150, 70];
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  aiDoc.layers[0]!.pngBase64 = (
    await sharp(data, { raw: { width: 64, height: 64, channels: 4 } })
      .png()
      .toBuffer()
  ).toString('base64');
  const skyMask = segmentMask(data, 64, 64, 'sky');
  assert(skyMask[4 * 64 + 4]! > 0.5 && skyMask[60 * 64 + 4]! < 0.3, 'sky segmentation');
  const peopleMask = segmentMask(data, 64, 64, 'people');
  assert(peopleMask[30 * 64 + 32]! > 0.5 && peopleMask[4 * 64 + 4]! < 0.2, 'people segmentation');
  const objectMask = segmentMask(data, 64, 64, 'object', { x: 26, y: 40 });
  assert(maskCoverage(objectMask) > 0.05 && objectMask[40 * 64 + 26] === 1, 'object selection');
  const { coverage } = await aiSelect(aiDoc, 'subject');
  assert(coverage > 0.02 && aiDoc.selection?.kind === 'mask', 'ai select subject mask selection');
  assert(selectionMask(aiDoc) !== null, 'mask selection alpha readable');
  await aiRemoveBackground(aiDoc, aiDoc.layers[0]!);
  assert(aiDoc.layers[0]!.maskPngBase64, 'remove background mask');
  const skyLayer = await aiSkyReplace(aiDoc, 'sunset', 0.4);
  assert(skyLayer.pngBase64.length > 0 && skyLayer.maskPngBase64, 'sky replacement layer');
  for (const filter of [
    'denoise',
    'colorize',
    'depth-blur',
    'skin-smoothing',
    'style-transfer',
    'landscape-mixer',
  ] as const) {
    const out = await neuralFilterRaw(data, 64, 64, filter, 0.8, data, 'autumn');
    assert(out.length === data.length && !out.equals(data), `neural filter ${filter}`);
  }
  const synthA = generativePixels(32, 32, 'ocean waves', 42);
  const synthB = generativePixels(32, 32, 'ocean waves', 42);
  assert(synthA.equals(synthB), 'generative deterministic seed');
  assert(!promptGuardrail('csam').allowed, 'prompt guardrail');
  const genLayer = await aiGenerativeFill(aiDoc, 'forest trees', { variations: 3 });
  assert(
    genLayer.kind === 'generative' && genLayer.generative?.variations.length === 3,
    'generative fill variations',
  );
  assert(
    genLayer.generative!.variations[0]!.pngBase64 !== genLayer.generative!.variations[1]!.pngBase64,
    'variations differ',
  );
  aiDoc.layers.push(genLayer);
  recordProvenance(aiDoc, 'generative-fill', 'dockflow-generative', {
    prompt: 'forest trees',
    seed: genLayer.generative?.seed,
    generated: true,
  });
  assert(verifyProvenance(aiDoc).valid, 'provenance chain valid');
  const embedded = embedCredentials(await exportPng(aiDoc), provenanceManifest(aiDoc));
  const extracted = extractCredentials(embedded) as {
    generatedContent?: boolean | undefined;
  } | null;
  assert(extracted?.generatedContent === true, 'content credentials embed/extract');
  const expandDoc = await createDocument('expand', 32, 32, {
    background: 'color',
    backgroundColor: { r: 90, g: 140, b: 200 },
  });
  const expanded = await aiGenerativeExpand(expandDoc, 'mountain sky', {
    left: 16,
    top: 8,
    right: 16,
    bottom: 8,
  });
  assert(
    expandDoc.width === 64 && expandDoc.height === 48 && expanded.kind === 'generative',
    'generative expand',
  );
  await aiUpscale(expandDoc, 2);
  assert(expandDoc.width === 128 && expandDoc.height === 96, 'ai upscale 2x');
}

// Slice 9: analysis + measurement + history brush + window/level + stack modes.
{
  const { historyBrushStroke, measureSelection, samplerReadouts, windowLevelLayer } = await import(
    '../../packages/server/src/image-analysis'
  );
  const doc = await createDocument('analysis', 40, 30, {
    background: 'color',
    backgroundColor: { r: 200, g: 40, b: 40 },
  });
  doc.measurementScale = { pixels: 10, logicalLength: 1, unit: 'cm' };
  doc.colorSamplers = [{ id: 's1', x: 5, y: 5, size: 3 }];
  const readouts = await samplerReadouts(doc);
  assert(readouts[0]?.rgb.r === 200 && readouts[0]?.hex === '#c82828', 'sampler readout');
  doc.selection = { kind: 'rect', x: 0, y: 0, width: 10, height: 10 };
  const measured = await measureSelection(doc);
  assert(measured !== null && Math.abs(measured.areaPx - 100) < 1, 'selection area px');
  assert(Math.abs(measured!.area.logical - 1) < 0.01, 'selection area logical cm^2');
  assert(measured!.perimeterPx >= 36, 'selection perimeter');
  // History brush restores source pixels; art-history stamps source colour.
  const sourceDoc = await createDocument('source', 40, 30, {
    background: 'color',
    backgroundColor: { r: 0, g: 0, b: 255 },
  });
  const sourcePng = (await exportPng(sourceDoc)).toString('base64');
  doc.selection = null;
  const layer = doc.layers[doc.layers.length - 1]!;
  const painted = await historyBrushStroke(doc, layer, sourcePng, {
    points: [{ x: 20, y: 15 }],
    size: 20,
    hardness: 1,
    opacity: 1,
    mode: 'history',
  });
  const paintedSample = await sampleColor({ ...doc, layers: [painted] }, 20, 15, 1);
  assert(paintedSample.b > 200, 'history brush restores blue');
  const art = await historyBrushStroke(doc, layer, sourcePng, {
    points: [{ x: 20, y: 15 }],
    size: 20,
    hardness: 0.5,
    opacity: 1,
    mode: 'art-history',
    seed: 7,
  });
  const artSample = await sampleColor({ ...doc, layers: [art] }, 20, 15, 5);
  assert(artSample.b > 100, 'art history brush stamps source colour');
  const windowed = await windowLevelLayer(doc, { mode: 'window', center: 100, width: 100 });
  const windowSample = await sampleColor(
    {
      ...doc,
      layers: [{ ...layer, pngBase64: windowed }],
    },
    5,
    5,
    1,
  );
  assert(windowSample.r === 255, 'window/level clips above window');
  const inverted = await windowLevelLayer(doc, {
    mode: 'window',
    center: 100,
    width: 100,
    invert: true,
  });
  const invertedSample = await sampleColor(
    { ...doc, layers: [{ ...layer, pngBase64: inverted }] },
    5,
    5,
    1,
  );
  assert(invertedSample.r === 0, 'window/level invert');
  for (const mode of ['variance', 'skewness', 'kurtosis', 'entropy'] as const) {
    const stacked = await stackStatisticsLayers(doc.layers, mode);
    assert(stacked.pngBase64.length > 100, `stack mode ${mode}`);
  }
}

// Slice 10: frame/video timeline, GIF + MP4 export, normal map,
// heightfield, variables/data sets.
{
  const {
    applyDataSet,
    exportAnimatedGif,
    exportTimelineVideo,
    heightfieldObj,
    normalMapFromLayer,
    probeVideo,
    renderFramePng,
  } = await import('../../packages/server/src/image-timeline');
  const { clampTimeline, DEFAULT_TIMELINE, parseDataSetCsv } = await import(
    '@dockflow/plugin-image/functions/image-timeline'
  );
  const doc = await createDocument('timeline', 32, 24, {
    background: 'color',
    backgroundColor: { r: 255, g: 0, b: 0 },
  });
  const top = doc.layers[doc.layers.length - 1]!;
  top.pngBase64 = (
    await sharp({
      create: { width: 32, height: 24, channels: 4, background: { r: 0, g: 0, b: 255, alpha: 1 } },
    })
      .png()
      .toBuffer()
  ).toString('base64');
  const state = (visible: boolean, opacity: number, offsetX = 0) => ({
    [doc.layers[0]!.id]: { visible: true, opacity: 1 },
    [top.id]: { visible, opacity, offsetX },
  });
  const timeline = clampTimeline({
    ...structuredClone(DEFAULT_TIMELINE),
    fps: 10,
    frames: [
      { id: 'f1', name: 'Frame 1', delayMs: 100, layerState: state(true, 1) },
      { id: 'f2', name: 'Frame 2', delayMs: 200, layerState: state(false, 1) },
      { id: 'f3', name: 'Frame 3', delayMs: 100, layerState: state(true, 0.5, 4) },
    ],
  });
  doc.timeline = timeline;
  const framePng = await renderFramePng(doc, timeline.frames[0]!);
  assert((await sharp(framePng).metadata()).width === 32, 'frame render size');
  const gif = await exportAnimatedGif(doc, timeline, { dither: true });
  assert(gif.subarray(0, 3).toString() === 'GIF', 'animated gif signature');
  const gifMeta = await sharp(gif, { animated: true }).metadata();
  assert((gifMeta.pages ?? 0) === 3, `gif pages (${gifMeta.pages})`);
  assert(gifMeta.delay?.[1] === 200, `gif frame delay (${gifMeta.delay})`);
  const mp4 = await exportTimelineVideo(doc, timeline, { format: 'mp4', fps: 10 });
  assert(mp4.subarray(4, 8).toString() === 'ftyp', 'mp4 ftyp box');
  const probe = await probeVideo(mp4.toString('base64'));
  assert(probe.width === 32 && probe.durationSec > 0.2, 'probe exported mp4');
  // Video timeline with opacity keyframes renders through docAtTime.
  const videoTimeline = clampTimeline({
    ...structuredClone(DEFAULT_TIMELINE),
    kind: 'video',
    fps: 10,
    clips: [
      {
        id: 'c1',
        layerId: top.id,
        name: 'Clip',
        startSec: 0,
        durationSec: 1,
        inSec: 0,
        outSec: 1,
        sourceFps: 24,
        interpretFps: 24,
        alphaMode: 'straight',
        keyframes: [
          { id: 'k1', property: 'opacity', timeSec: 0, value: 0, interpolation: 'linear' },
          { id: 'k2', property: 'opacity', timeSec: 1, value: 1, interpolation: 'linear' },
        ],
      },
    ],
  });
  const webm = await exportTimelineVideo(doc, videoTimeline, { format: 'webm', fps: 5 });
  assert(webm.length > 100, 'webm export bytes');
  const normal = await normalMapFromLayer(doc, top, 2);
  const normalSample = await sampleColor(
    { ...doc, layers: [{ ...top, pngBase64: normal }] },
    16,
    12,
    1,
  );
  assert(normalSample.b > 200, 'flat normal map points +Z (blue)');
  const obj = await heightfieldObj(doc, top, { depth: 1, step: 8 });
  assert(obj.includes('\nv ') && obj.includes('\nf '), 'heightfield obj vertices/faces');
  // Variables: text + visibility + pixel replacement via data sets.
  const { renderTextLayer } = await import('../../packages/server/src/image-type-shape');
  const textParams = {
    text: 'Hello',
    x: 2,
    y: 2,
    fontFamily: 'DejaVu Sans',
    fontSize: 10,
    color: { r: 0, g: 0, b: 0 },
  };
  const textLayer = {
    id: 'text-layer',
    name: 'Headline',
    visible: true,
    opacity: 1,
    blendMode: 'normal' as const,
    kind: 'text' as const,
    text: textParams,
    pngBase64: (await renderTextLayer(doc, textParams)).pngBase64,
  };
  doc.layers.push(textLayer);
  const variables = [
    { id: 'v1', name: 'headline', kind: 'text' as const, layerId: 'text-layer' },
    { id: 'v2', name: 'showBadge', kind: 'visibility' as const, layerId: top.id },
    { id: 'v3', name: 'swatch', kind: 'pixel' as const, layerId: doc.layers[0]!.id },
  ];
  const parsed = parseDataSetCsv('name,headline,showBadge,swatch\nSpring,World,false,#00ff00\n');
  const applied = await applyDataSet(doc, variables, parsed.rows[0]!);
  assert(applied.applied.length === 3 && applied.skipped.length === 0, 'data set applied');
  const appliedText = applied.doc.layers.find((l) => l.id === 'text-layer')!;
  assert(appliedText.text?.text === 'World', 'text variable replaced');
  assert(applied.doc.layers.find((l) => l.id === top.id)!.visible === false, 'visibility variable');
  const swatch = await sampleColor({ ...applied.doc, layers: [applied.doc.layers[0]!] }, 4, 4, 1);
  assert(swatch.g > 200 && swatch.r < 80, 'pixel variable hex fill');
}

// Slice 11: actions / batch / scripts / plugins / contact sheet.
{
  const { sampleActionSets, exportActionSetFile, importActionSetFile, validatePluginManifest } =
    await import('@dockflow/plugin-image/functions/image-automation');
  const { playAction, imageProcessor, contactSheet, picturePackage, pdfPresentation } =
    await import('../../packages/server/src/image-automation');
  const { runImageScript, runPlugin } = await import('../../packages/server/src/image-scripting');
  const sets = sampleActionSets();
  assert(
    importActionSetFile(exportActionSetFile(sets[0]!))[0]!.id === 'default-actions',
    'atn roundtrip',
  );
  const d = await createDocument('Auto', 80, 40, { background: 'white' });
  const sepia = await playAction(d, sets, 'sepia');
  assert(sepia.log.length === 2, 'sepia action played');
  const stopped = await playAction(d, sets, 'flatten-export');
  assert(
    !!stopped.stoppedAt && stopped.doc.layers.length === d.layers.length,
    'stop halts before flatten',
  );
  const confirmed = await playAction(d, sets, 'flatten-export', { confirmStops: true });
  assert(confirmed.doc.layers.length === 1, 'confirmed stop flatten');
  const conditional = await playAction(d, sets, 'web-1024');
  assert(conditional.doc.width === 1024, 'conditional landscape resize');
  const batch = await imageProcessor([d, { ...d, id: 'x2', name: 'Second' }], sets, {
    formats: [
      { format: 'jpeg', quality: 80, resizeToFit: { width: 40, height: 40 } },
      { format: 'psd' },
      { format: 'tiff' },
    ],
    naming: { template: '{name}-{serial}' },
  });
  assert(
    batch.files.length === 6 && batch.errors.length === 0,
    `processor files ${batch.files.length}`,
  );
  assert(
    batch.files[0]!.width === 40 && batch.files[0]!.name.endsWith('.jpg'),
    'processor resize+naming',
  );
  assert(
    Buffer.from(batch.files[1]!.dataBase64, 'base64').subarray(0, 4).toString() === '8BPS',
    'processor psd',
  );
  const scripted = await runImageScript(
    d,
    `console.log(app.activeDocument.name, app.activeDocument.layers.length);
     app.activeDocument.adjust({ invert: true });
     app.activeDocument.duplicateLayer();`,
  );
  assert(scripted.log[0]!.includes('Auto'), 'script log + object model');
  assert(scripted.doc.layers.length === d.layers.length + 1, 'script duplicate layer');
  let escaped = false;
  try {
    await runImageScript(d, `process.exit(1)`);
  } catch {
    escaped = true;
  }
  assert(escaped, 'script sandbox has no process');
  const { plugin } = validatePluginManifest({
    id: 'acme.soften',
    name: 'Soften',
    version: '1.0.0',
    kind: 'filter',
    steps: [{ kind: 'filter', filter: 'gaussian-blur', params: { radius: 2 } }],
  });
  const plugged = await runPlugin(d, plugin!);
  assert(plugged.log[0]!.includes('Soften'), 'plugin filter ran');
  const sheet = await contactSheet([d, d], { columns: 2 });
  const sheetMeta = await sharp(sheet).metadata();
  assert(sheetMeta.width === 1240 && sheetMeta.height === 1754, 'contact sheet page');
  const pkg = await picturePackage(d, [{ width: 400, height: 300, count: 2 }]);
  assert((await sharp(pkg).metadata()).width === 1240, 'picture package page');
  const pdf = await pdfPresentation([d, d]);
  assert(pdf.subarray(0, 4).toString() === '%PDF', 'pdf presentation');
}

// Slice 12: workspace / preferences / performance / home.
{
  const lib = await import('@dockflow/plugin-image/functions/image-workspace');
  const server = await import('../../packages/server/src/image-workspace');
  assert(lib.BUILTIN_WORKSPACES.length === 7, 'seven builtin workspaces');
  assert(lib.IMAGE_PANELS.length >= 33, 'panel catalogue');
  let state = lib.defaultWorkspaceState();
  state = lib.saveCustomWorkspace(state, { name: 'Smoke WS', panels: ['layers', 'history'] });
  assert(lib.activeWorkspace(state).name === 'Smoke WS', 'custom workspace active');
  state = lib.toggleWorkspacePanel(state, 'essentials', 'navigator');
  assert(state.builtinOverrides.essentials?.includes('navigator'), 'builtin panel override');
  const prefs = lib.normalizePreferences({ performance: { memoryUsagePercent: 500 } });
  assert(prefs.performance?.memoryUsagePercent === 100, 'preference clamp');
  assert(lib.preferenceDiffs(prefs).length === 1, 'preference diff');
  const est = lib.performanceEstimate({
    totalMemoryBytes: 16 * 1024 ** 3,
    memoryUsagePercent: 70,
    width: 4000,
    height: 3000,
    layerCount: 10,
    historyStates: 50,
    cacheLevels: 4,
    graphicsProcessor: true,
  });
  assert(est.cachePyramid.length === 4 && est.efficiencyPercent === 100, 'performance estimate');
  assert(lib.convertUnit(1, 'inches', 'pixels', 300) === 300, 'unit conversion');
  assert(lib.rulerTicks(1000, 'pixels')[0]?.label === '0', 'ruler ticks');
  assert(
    lib.simulateColourVision({ r: 255, g: 0, b: 0 }, 'protanopia').r === Math.round(0.567 * 255),
    'colour vision simulation',
  );
  const { kys } = lib.exportShortcutSet(state.shortcutSet);
  assert(lib.importShortcutSet(kys).bindings['tool.brush'] === 'b', 'kys roundtrip');
  const saved = await server.saveWorkspaceState('smoke-user', state);
  const loaded = await server.loadWorkspaceState('smoke-user');
  assert(loaded.activeWorkspaceId === saved.activeWorkspaceId, 'workspace state persists');
  const readout = await server.performanceReadout('smoke-user', {
    width: 800,
    height: 600,
    layerCount: 3,
  });
  assert(readout.totalMemoryBytes > 0 && readout.cachePyramid.length >= 1, 'performance readout');
}

// Slice 13: collaboration, cloud & sharing (§24) end-to-end via the router.
{
  const { imageRouter } = await import('../../packages/server/src/image');
  const stamp = Date.now().toString(36);
  const callerFor = (id: string, email: string, name: string) =>
    imageRouter.createCaller({
      session: { user: { id: `${id}-${stamp}`, email, name } },
      headers: new Headers(),
    } as never);
  const owner = callerFor('smoke-owner', 'owner@example.com', 'Owner');
  const ana = callerFor('smoke-ana', 'ana@example.com', 'Ana');
  const bob = callerFor('smoke-bob', 'bob@example.com', 'Bob');
  const carol = callerFor('smoke-carol', 'carol@example.com', 'Carol');
  const doc = await owner.create({ name: 'Collab Smoke', width: 64, height: 48 });
  try {
    await owner.inviteToEdit({
      id: doc.id,
      email: 'ana@example.com',
      role: 'editor',
      expiresDays: 7,
    });
    const pending = await ana.sharedWithMe();
    assert(
      pending.items.some((s) => s.documentId === doc.id && s.status === 'pending'),
      'pending invite listed',
    );
    const accepted = await ana.respondToInvite({ id: doc.id, accept: true });
    assert(accepted.role === 'editor', 'invite accepted as editor');
    const sharedDoc = await ana.get({ id: doc.id });
    assert(sharedDoc.id === doc.id, 'editor opens shared document');
    const edited = await ana.addLayer({ id: doc.id, name: 'Ana layer' });
    assert(
      edited.layers.some((l) => l.name === 'Ana layer'),
      'editor edits shared document',
    );
    const listed = await ana.list();
    assert(
      listed.items.some((d) => d.id === doc.id && d.sharedRole === 'editor'),
      'shared document in editor list',
    );
    await owner.inviteToEdit({ id: doc.id, email: 'bob@example.com', role: 'viewer' });
    await bob.respondToInvite({ id: doc.id, accept: true });
    assert((await bob.get({ id: doc.id })).id === doc.id, 'viewer opens shared document');
    let viewerEditBlocked = false;
    try {
      await bob.addLayer({ id: doc.id, name: 'Nope' });
    } catch {
      viewerEditBlocked = true;
    }
    assert(viewerEditBlocked, 'viewer edit refused');
    let viewerCommentBlocked = false;
    try {
      await bob.addComment({ id: doc.id, x: 0.5, y: 0.5, body: 'viewer comment' });
    } catch {
      viewerCommentBlocked = true;
    }
    assert(viewerCommentBlocked, 'viewer comment refused');
    const { token } = await owner.createShareLink({
      id: doc.id,
      role: 'commenter',
      allowGuestComment: true,
      expiresDays: 1,
    });
    const redeemed = await carol.redeemShareLink({ id: doc.id, token, displayName: 'Carol Guest' });
    assert(redeemed.role === 'commenter', 'share link redeemed as commenter');
    const { comment, summary } = await carol.addComment({
      id: doc.id,
      x: 0.25,
      y: 0.75,
      body: 'Review pin @owner@example.com',
    });
    assert(comment!.mentions.includes('owner@example.com'), 'comment mention extracted');
    assert(summary.unresolved === 1, 'unresolved comment counted');
    await ana.replyComment({ id: doc.id, commentId: comment!.id, body: 'On it' });
    const resolved = await owner.resolveComment({
      id: doc.id,
      commentId: comment!.id,
      resolved: true,
    });
    assert(resolved.summary.unresolved === 0, 'comment resolved');
    const presence = await ana.presenceHeartbeat({
      id: doc.id,
      cursor: { x: 0.4, y: 0.6 },
      selectionLabel: 'rect selection',
    });
    assert(
      presence.presence.some((p) => p.name === 'Ana'),
      'presence heartbeat visible',
    );
    const lock = await ana.acquireEditLock({ id: doc.id });
    assert(lock.acquired, 'editor acquires edit lock');
    const blocked = await owner.acquireEditLock({ id: doc.id });
    assert(!blocked.acquired && blocked.lock?.name === 'Ana', 'lock blocks second editor');
    await ana.releaseEditLock({ id: doc.id });
    const version = await owner.saveCloudVersion({ id: doc.id, label: 'Review baseline' });
    assert(version.version.checksum.length === 8, 'cloud version checksum');
    const cloud = await ana.cloudDocument({ id: doc.id });
    assert(cloud.versions.length === 1 && cloud.role === 'editor', 'cloud document + versions');
    const restored = await ana.restoreCloudVersion({ id: doc.id, versionId: version.version.id });
    assert(restored.doc.id === doc.id, 'editor restores cloud version');
    await ana.queueOfflineOperation({
      id: doc.id,
      kind: 'brush',
      label: 'Offline stroke',
      target: 'layer-1',
    });
    const flushed = await ana.flushOfflineQueue({ id: doc.id });
    assert(flushed.flushed.length === 1 && flushed.queuedOps.length === 0, 'offline queue flushes');
    await owner.shareLibrary({
      id: doc.id,
      name: 'Brand swatches',
      kind: 'swatches',
      visibility: 'team',
      sharedWith: [{ email: 'ana@example.com', role: 'viewer' }],
      itemCount: 12,
    });
    assert(
      (await ana.sharedLibraries()).some((l) => l.name === 'Brand swatches'),
      'shared library visible',
    );
    const fonts = await owner.documentFonts({ id: doc.id });
    assert(Array.isArray(fonts.available), 'document fonts status');
    const stock = await owner.searchStock({ query: 'mountain sunrise' });
    assert(
      stock.assets.some((a) => a.id === 'alpine-dawn'),
      'stock search',
    );
    const preview = await owner.stockPreview({ assetId: 'alpine-dawn', width: 320 });
    assert(preview.plan.watermark && preview.pngBase64.length > 100, 'stock watermark preview');
    const placed = await owner.placeStock({ id: doc.id, assetId: 'alpine-dawn' });
    assert(
      placed.doc.layers.some((l) => l.stock?.assetId === 'alpine-dawn' && !l.stock.licensed),
      'stock placed watermarked',
    );
    const licensed = await owner.licenseStock({ id: doc.id, assetId: 'alpine-dawn' });
    assert(
      licensed.doc.layers.some((l) => l.stock?.assetId === 'alpine-dawn' && l.stock.licensed),
      'stock licensed on document',
    );
    const team = await ana.teamWorkspace();
    assert(team.summary.sharedWithMe >= 1, 'team workspace summary');
    const companion = await owner.webCompanionStatus({ width: 390, touch: true });
    assert(companion.formFactor === 'phone', 'web companion status');
  } finally {
    await owner.delete({ id: doc.id });
  }
}

// Slice 14: accessibility, i18n & formats (§25/§26) end-to-end via the router.
{
  const { imageRouter } = await import('../../packages/server/src/image');
  const stamp = Date.now().toString(36);
  const caller = imageRouter.createCaller({
    session: { user: { id: `smoke-access-${stamp}`, email: 'access@example.com', name: 'Access' } },
    headers: new Headers(),
  } as never);
  const doc = await caller.create({ name: 'Access Smoke', width: 32, height: 24 });
  try {
    const prefs = await caller.saveAccessibilityPrefs({
      prefs: { locale: 'sk', highContrast: true, uiFontScale: 1.25, cursorSize: 'large' },
    });
    assert(prefs.locale === 'sk' && prefs.highContrast, 'accessibility prefs saved');
    assert((await caller.accessibilityPrefs()).uiFontScale === 1.25, 'accessibility prefs persist');
    const keyboard = await caller.keyboardCommands({ locale: 'cs' });
    assert(keyboard.commands.length > 60, 'keyboard catalogue localised');
    assert(
      (await caller.nextFocusRegion({ current: 'canvas' })).region === 'layers-panel',
      'focus cycling',
    );
    await caller.setAltText({ id: doc.id, altText: 'Testovací obrázok' });
    const described = await caller.describeDocument({ id: doc.id, locale: 'sk' });
    assert(described.description.includes('Testovací'), 'document description carries alt text');
    const contrast = await caller.contrastCheck({ foreground: '#ffffff', background: '#000000' });
    assert(contrast.aaaNormal && contrast.ratio > 20, 'contrast checker AAA');
    const catalogue = await caller.formatCatalogue();
    assert(catalogue.formats.length >= 40, 'format catalogue complete');
    for (const format of ['bmp', 'tga', 'ppm', 'pam', 'ico', 'wbmp', 'psd'] as const) {
      const exported = await caller.exportFormat({ id: doc.id, format });
      assert(exported.bytes > 18, `${format} export bytes`);
      const detected = await caller.detectFormat({
        dataBase64: exported.dataBase64.slice(0, 4096),
      });
      if (['bmp', 'ppm', 'pam', 'ico', 'psd'].includes(format)) {
        assert(detected.format !== null, `${format} detected from magic bytes`);
      }
      if (['bmp', 'tga', 'ppm', 'pam', 'wbmp'].includes(format)) {
        const imported = await caller.importFormat({
          name: exported.name,
          dataBase64: exported.dataBase64,
        });
        assert(
          imported.doc.width === 32 && imported.doc.height === 24,
          `${format} import round-trip`,
        );
        await caller.delete({ id: imported.doc.id });
      }
    }
    const fidelity = await caller.fidelityReport({ id: doc.id });
    assert(fidelity.format === 'psd' && fidelity.compositeIncluded, 'fidelity report');
    const swatches = [{ name: 'Červená', r: 200, g: 30, b: 40 }];
    for (const format of ['aco', 'ase'] as const) {
      const exported = await caller.exportSwatches({ format, swatches });
      const imported = await caller.importSwatches({ format, dataBase64: exported.dataBase64 });
      assert(imported.swatches[0]?.name === 'Červená', `${format} swatch round-trip`);
    }
    const lut = await caller.exportCubeLut({ grade: 'mono', size: 4 });
    const applied = await caller.applyCubeLut({ id: doc.id, text: lut.text });
    assert(
      applied.layers.some((l) => l.name.startsWith('LUT:')),
      'cube LUT applied as layer',
    );
    const drop = await caller.dropPlan({ fileNames: ['a.bmp', 'b.heic'] });
    assert(
      drop.plan[0]!.action === 'open-as-document' && drop.plan[1]!.action === 'open-as-document',
      'drop plan honest',
    );
  } finally {
    await caller.delete({ id: doc.id });
  }
}

// Slice 15: core engine, menus & shortcuts (§27/§28/§29) via the router.
{
  const { imageRouter } = await import('../../packages/server/src/image');
  const stamp = Date.now().toString(36);
  const caller = imageRouter.createCaller({
    session: { user: { id: `smoke-engine-${stamp}`, email: 'engine@example.com', name: 'Engine' } },
    headers: new Headers(),
  } as never);
  const doc = await caller.create({ name: 'Engine Smoke', width: 600, height: 300 });
  try {
    const report = await caller.engineReport({ id: doc.id });
    assert(report.tiles.count === 6 && report.mipLevels.length > 5, 'tile grid + mip pyramid');
    assert(report.nonDestructive.total >= 1, 'non-destructive audit');
    const tile = await caller.renderTile({ id: doc.id, tx: 2, ty: 1 });
    assert(tile.rect.width === 88 && tile.pngBase64.length > 100, 'tile render');
    const dirty = await caller.dirtyTiles({ id: doc.id, x: 250, y: 250, width: 20, height: 20 });
    assert(dirty.count === 4 && dirty.tiles[0]!.checksum.length === 16, 'dirty tiles + checksums');
    const mip = await caller.renderMip({ id: doc.id, zoom: 0.25 });
    assert(
      (mip?.mip?.level ?? 0) >= 1 && (mip?.pngBase64.length ?? 0) > 100,
      'mip render for zoom',
    );
    const sum1 = await caller.documentChecksum({ id: doc.id });
    const sum2 = await caller.documentChecksum({ id: doc.id });
    assert(sum1.checksum === sum2.checksum, 'deterministic checksum');
    await caller.recordJournal({ id: doc.id, operation: 'smoke checkpoint' });
    const journal = await caller.journal({ id: doc.id });
    assert(journal.recovery.recoverable, 'journal recovery point');
    const { job } = await caller.backgroundExport({ id: doc.id, format: 'png' });
    let result = await caller.engineJobResult({ jobId: job.id });
    for (let i = 0; i < 50 && result.job.status !== 'done'; i++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      result = await caller.engineJobResult({ jobId: job.id });
    }
    assert(
      result.job.status === 'done' && (result.result?.dataBase64.length ?? 0) > 100,
      'background export completes',
    );
    const menus = await caller.menuCatalogue({ query: 'liquify' });
    assert(
      menus.summary.total > 200 && menus.matches[0]?.id === 'filter.liquify',
      'menu catalogue search',
    );
    const shortcuts = await caller.shortcutCatalogue({ query: 'free transform', platform: 'mac' });
    assert(shortcuts.shortcuts[0]?.displayKeys === 'Cmd+T', 'shortcut mac mapping');
    assert(shortcuts.conflicts.shellConflicts.length > 0, 'shell conflicts documented');
    assert(
      (await caller.cycleTool({ key: 'M', currentTool: 'Rectangle Marquee' })).tool ===
        'Elliptical Marquee',
      'tool cycling',
    );
    assert((await caller.numberKeyPercent({ digits: '37' })).percent === 37, 'number-key percent');
    assert(
      (await caller.blendModeForLetter({ letter: 'M' })).blendMode === 'multiply',
      'blend letter',
    );
    assert(
      (await caller.validateShortcutSet({ overrides: { 'file.save': 'Ctrl+Alt+S' } })).ok,
      'shortcut set validates',
    );
  } finally {
    await caller.delete({ id: doc.id });
  }
}

// Slice 16: options bar & dialogs (§30/§31) via the router.
{
  const { imageRouter } = await import('../../packages/server/src/image');
  const stamp = Date.now().toString(36);
  const caller = imageRouter.createCaller({
    session: {
      user: { id: `smoke-options-${stamp}`, email: 'options@example.com', name: 'Options' },
    },
    headers: new Headers(),
  } as never);
  const catalogue = await caller.toolOptionsCatalogue({ query: 'wand' });
  assert(
    catalogue.total >= 60 && catalogue.tools[0]?.tool === 'Magic Wand',
    'tool options catalogue',
  );
  const saved = await caller.saveToolOptions({
    state: { Brush: { size: 120, symmetry: 'vertical' }, Crop: { ratioPreset: '16:9' } },
  });
  assert(
    saved?.state.Brush?.size === 120 && saved?.persisted.Brush?.size === 120,
    'tool options persist diff',
  );
  const reloaded = await caller.toolOptionsState();
  assert(
    reloaded?.state.Brush?.symmetry === 'vertical' && reloaded?.state.Crop?.ratioPreset === '16:9',
    'tool options survive reload',
  );
  const behaviour = await caller.toolBehaviour({
    canvas: { width: 1600, height: 900 },
    cropPreset: '1:1',
    selectionOperation: 'add',
    currentMask: [1, 0],
    nextMask: [0, 1],
    brush: { size: 100, opacity: 80, pressureSize: true },
    pressure: 0.5,
    zoomMode: 'fit',
    viewport: { width: 800, height: 600 },
  });
  assert(behaviour.cropRect?.width === 900, 'crop ratio rect');
  assert(behaviour.selectionMask?.join(',') === '1,1', 'selection add operation');
  assert(behaviour.brush?.size === 50, 'brush pressure dynamics');
  assert(Math.abs((behaviour.zoomScale ?? 0) - 0.5) < 0.001, 'zoom fit scale');
  const reset = await caller.resetToolOptions({ tool: 'Brush' });
  assert(
    reset?.state.Brush?.size === 30 && reset?.state.Crop?.ratioPreset === '16:9',
    'reset tool only',
  );
  const dialogs = await caller.dialogCatalogue({ query: 'liquify' });
  assert(dialogs.total >= 50 && dialogs.dialogs[0]?.id === 'liquify', 'dialog catalogue search');
  const estimate = await caller.imageSizeEstimate({ width: 1000, height: 1000, layers: 2 });
  assert(estimate.uncompressedBytes === 8_000_000, 'image size estimate');
  await caller.presetManager({
    type: 'brushes',
    action: 'append',
    items: [{ name: 'Smoke Brush' }],
  });
  const lib = await caller.presetLibrary();
  assert(
    lib.library.brushes.some((i) => i.name === 'Smoke Brush'),
    'preset manager append',
  );
  const plan = await caller.resolutionPlan({
    missing: [
      { kind: 'font', name: 'Fancy', suggestion: 'Inter' },
      { kind: 'font', name: 'X' },
    ],
  });
  assert(plan.resolved === 1 && plan.skipped === 1, 'missing-resource resolution plan');
}

// Slice 17: presets & content libraries (§32) via the router.
{
  const { imageRouter } = await import('../../packages/server/src/image');
  const stamp = Date.now().toString(36);
  const caller = imageRouter.createCaller({
    session: {
      user: { id: `smoke-presets-${stamp}`, email: 'presets@example.com', name: 'Presets' },
    },
    headers: new Headers(),
  } as never);
  const catalogue = await caller.presetCatalogue({ query: 'sunset' });
  assert(
    catalogue.summary.totalItems > 90 && catalogue.summary.types.length === 15,
    'preset catalogue summary',
  );
  assert(
    catalogue.matches[0]?.name === 'Sunset' && catalogue.matches[0].thumbnail.kind === 'gradient',
    'preset search + thumbnail',
  );
  const loaded = await caller.presetContentOp({
    action: 'load-set',
    setId: 'brushes:dry-media',
    mode: 'append',
  });
  assert(loaded.state.items.length === 5, 'load-set append');
  const grouped = await caller.presetContentOp({
    action: 'create-group',
    type: 'brushes',
    group: 'Favourites',
  });
  assert(grouped.state.groups.brushes?.includes('Favourites'), 'create group');
  const moved = await caller.presetContentOp({
    action: 'move',
    id: loaded.state.items[0]!.id,
    group: 'Favourites',
    index: 4,
  });
  assert(moved.state.items.at(-1)?.group === 'Favourites', 'move/reorder into group');
  const exported = await caller.exportPresetFile({ type: 'brushes' });
  assert(exported.count === 5 && exported.filename.endsWith('.abr.json'), 'export preset file');
  const imported = await caller.importPresetFile({ content: exported.content, mode: 'append' });
  assert(
    imported.added === 5 && imported.renamed.length === 5,
    'import preset file renames duplicates',
  );
  const plan = await caller.presetApplyPlan({ id: 'brushes:general-brushes:soft-round' });
  assert(plan.action === 'set-brush-options', 'preset apply plan');
  const samples = await caller.sampleContent();
  assert(
    samples.samples.length === 6 && samples.tutorials.length === 4,
    'sample content catalogue',
  );
  const opened = await caller.openSample({ sampleId: 'sample-landscape' });
  assert(
    opened.width === 1600 && opened.height === 1000 && opened.layers.length >= 1,
    'open sample as document',
  );
  const reloaded = await caller.presetContentState();
  assert(reloaded.state.items.length === 10, 'user presets persist per account');

  // Slice 18: tool inventory verification (§33)
  const inventory = await caller.toolInventory();
  assert(
    inventory.summary.tools >= 70 && inventory.summary.groups === 21,
    'tool inventory summary',
  );
  const magic = await caller.toolInventory({ query: 'magic' });
  assert(
    magic.tools.some((t) => t.id === 'magic-wand'),
    'tool inventory search',
  );
  const verified = await caller.verifyTools();
  assert(
    verified.failed === 0 && verified.passed === inventory.summary.tools,
    'every tool probe passes',
  );
  const probe = await caller.toolProbe({ id: 'brush' });
  assert(probe.pass && probe.evidence.includes('falloff'), 'single tool probe evidence');

  // Slice 19: verification matrices (§34)
  const matrixCatalogue = await caller.verificationCatalogue();
  assert(matrixCatalogue.sections.length === 5, 'verification catalogue sections');
  assert(
    matrixCatalogue.exportMatrix.length === 24 &&
      ['cineon', 'dpx', 'pcx', 'sgi', 'iff', 'jp2'].every((format) =>
        matrixCatalogue.exportMatrix.some((row) => row.format === format),
      ),
    'export matrix formats',
  );
  const matrices = await caller.verifyMatrices();
  for (const section of matrices.sections)
    assert(section.failed === 0, `verification matrix ${section.section} passes`);
  const blendOnly = await caller.verifyMatrices({ section: 'blend' });
  assert(
    blendOnly.sections.length === 1 && blendOnly.sections[0]!.passed >= 30,
    'blend matrix modes verified',
  );

  // Slice 20: filter-by-filter verification (§35)
  const filterCatalogue = await caller.filterCatalogue();
  assert(
    filterCatalogue.summary.total === 115 && filterCatalogue.filters.length === 115,
    'filter catalogue complete',
  );
  const oil = await caller.filterCatalogue({ query: 'oil' });
  assert(oil.filters.length === 1 && oil.filters[0]!.id === 'oil-paint', 'filter catalogue search');
  const filterResults = await caller.verifyFilters();
  assert(
    filterResults.total === 115 && filterResults.failed === 0 && filterResults.passed === 115,
    'every filter passes destructive + smart + masked verification',
  );
  const sketchOnly = await caller.verifyFilters({ group: 'Sketch' });
  assert(
    sketchOnly.groups.length === 1 && sketchOnly.passed === 14,
    'sketch filter group verified',
  );
  const filterProbe = await caller.filterProbe({ id: 'stained-glass' });
  assert(filterProbe.pass && filterProbe.maskRespected, 'single filter probe evidence');
  const galleryDoc = await caller.create({
    name: 'filter-gallery',
    width: 64,
    height: 48,
    background: 'color',
    backgroundColor: { r: 90, g: 140, b: 200 },
  });
  const galleryLayer = galleryDoc.layers[0]!.id;
  const painted = await caller.applyFilter({
    id: galleryDoc.id,
    layerId: galleryLayer,
    filter: 'flame',
    params: { amount: 1, seed: 7, centerX: 0.5, centerY: 0.85 },
  });
  assert(
    painted.layers[0]!.pngBase64 !== galleryDoc.layers[0]!.pngBase64,
    'gallery filter applies destructively',
  );
  const smartPainted = await caller.applyFilter({
    id: galleryDoc.id,
    layerId: galleryLayer,
    filter: 'stained-glass',
    params: { cellSize: 12, amount: 1, seed: 7 },
    asSmartFilter: true,
  });
  assert(
    smartPainted.layers[0]!.smartFilters?.some((f) => f.filter === 'stained-glass'),
    'gallery filter applies as smart filter',
  );

  // Slice 21: Camera Raw panel-by-panel verification (§36)
  const rawCatalogue = await caller.rawPanelCatalogue();
  assert(
    rawCatalogue.summary.panels === 14 && rawCatalogue.panels.length === 14,
    'camera raw panel catalogue complete',
  );
  const maskingSearch = await caller.rawPanelCatalogue({ query: 'defringe' });
  assert(
    maskingSearch.panels.some((panel) => panel.id === 'optics'),
    'camera raw catalogue search',
  );
  const rawResults = await caller.verifyRawPanels();
  assert(
    rawResults.total === 14 && rawResults.failed === 0 && rawResults.passed === 14,
    'every camera raw panel passes reference-photo verification',
  );
  const maskingProbe = await caller.rawPanelProbe({ id: 'masking' });
  assert(maskingProbe.pass, 'single camera raw panel probe evidence');
  const rawDoc = await caller.create({
    name: 'raw-panels',
    width: 96,
    height: 72,
    background: 'color',
    backgroundColor: { r: 100, g: 150, b: 210 },
    // Print resolution so the slice-25 PDF/X export validates (>=200 ppi).
    resolution: 300,
  });
  const rawLayer = rawDoc.layers[0]!.id;
  const hist = await caller.rawHistogram({ id: rawDoc.id, layerId: rawLayer });
  assert(
    hist.luminance.reduce((a, b) => a + b, 0) === 96 * 72 && hist.regions.length === 5,
    'raw histogram bins + drag regions',
  );
  const developed = await caller.rawDevelop({
    id: rawDoc.id,
    layerId: rawLayer,
    settings: {
      pointColor: { hue: 210, range: 60, saturationShift: 50 },
      healSpots: [{ x: 48, y: 36, radius: 8, mode: 'remove' }],
      crop: { x: 0.25, y: 0.25, width: 0.5, height: 0.5 },
    },
    masks: [{ kind: 'sky', settings: { exposure: -1 } }],
    asNewLayer: true,
  });
  assert(
    developed.layers.length === rawDoc.layers.length + 1 &&
      developed.layers.at(-1)!.rawSettings?.crop?.width === 0.5 &&
      developed.layers.at(-1)!.pngBase64 !== rawDoc.layers[0]!.pngBase64,
    'point colour + heal + crop + sky mask develop as new layer',
  );
  // Slice 22: scripting / plugin API surface (§37)
  const apiCatalogue = await caller.scriptApiCatalogue();
  assert(
    apiCatalogue.summary.areas >= 11 && apiCatalogue.summary.members > 50,
    'scripting API catalogue complete',
  );
  const apiSearch = await caller.scriptApiCatalogue({ query: 'artboard' });
  assert(
    apiSearch.areas.some((area) => area.id === 'guides-artboards'),
    'scripting API catalogue search',
  );
  const apiResults = await caller.verifyScriptApi();
  assert(
    apiResults.failed === 0 && apiResults.passed === apiResults.total,
    'every scripting API area passes fixture verification',
  );
  const pluginProbe = await caller.scriptApiProbe({ id: 'plugins' });
  assert(pluginProbe.pass, 'plugin lifecycle probe evidence');
  const scripted = await caller.runScript({
    id: rawDoc.id,
    script: `const d = app.activeDocument;
      d.addGuide('vertical', 12);
      d.selection.selectRect(2, 2, 10, 10);
      d.saveSelectionAsChannel('Subject');
      d.setMetadata({ title: 'Scripted' });
      console.log(app.apiVersion, d.channels.length);`,
  });
  assert(
    scripted.doc.guides?.length === 1 &&
      scripted.doc.channels?.some((c) => c.name === 'Subject') &&
      scripted.doc.metadata?.title === 'Scripted',
    'script object model writes persist',
  );
  const lifecycle = await caller.pluginLifecycle({
    id: rawDoc.id,
    op: 'install',
    manifest: {
      id: 'smoke-filter',
      name: 'Smoke Filter',
      version: '1.0.0',
      kind: 'filter',
      steps: [{ kind: 'adjust', invert: true }],
    },
  });
  assert(
    lifecycle.plugins.some((plugin) => plugin.id === 'smoke-filter' && plugin.enabled),
    'plugin install lifecycle',
  );
  const disabled = await caller.pluginLifecycle({
    id: rawDoc.id,
    op: 'disable',
    pluginId: 'smoke-filter',
  });
  assert(
    disabled.plugins.find((plugin) => plugin.id === 'smoke-filter')?.enabled === false,
    'plugin disable lifecycle',
  );
  const deniedRun = await caller.runPlugin({ id: rawDoc.id, pluginId: 'smoke-filter' });
  assert(deniedRun.ok === false, 'disabled plugin refuses to run');
  // Slice 23: import workflows (§38)
  const importCatalogue = await caller.importCatalogue();
  assert(
    importCatalogue.summary.sources >= 15 && importCatalogue.scanner.status === 'status',
    'import source catalogue + scanner status',
  );
  const importSearch = await caller.importCatalogue({ query: 'linked' });
  assert(
    importSearch.sources.some((source) => source.id === 'place-linked'),
    'import catalogue search',
  );
  const importResults = await caller.verifyImport();
  assert(
    importResults.failed === 0 && importResults.passed === importResults.total,
    'every import workflow passes fixture verification',
  );
  const placeProbe = await caller.importProbe({ id: 'place' });
  assert(placeProbe.pass, 'single import probe evidence');
  const solidPng = async (w: number, h: number, r: number, g: number, b: number) =>
    (
      await sharp({
        create: { width: w, height: h, channels: 4, background: { r, g, b, alpha: 1 } },
      })
        .png()
        .toBuffer()
    ).toString('base64');
  const placedDoc = await caller.placeImage({
    id: rawDoc.id,
    name: 'smoke-red.png',
    dataBase64: await solidPng(200, 100, 255, 0, 0),
    linked: true,
    sourceRef: 'smoke-red.png',
  });
  const placedLayer = placedDoc.layers.find(
    (layer) => layer.placed?.sourceName === 'smoke-red.png',
  );
  assert(
    placedLayer?.kind === 'smart' &&
      placedLayer.placed?.linked === true &&
      placedLayer.placed.rect.width === 96,
    'place linked smart object fit to canvas',
  );
  const replacedDoc = await caller.replacePlacedContents({
    id: rawDoc.id,
    layerId: placedLayer!.id,
    name: 'smoke-green.png',
    dataBase64: await solidPng(50, 50, 0, 200, 0),
  });
  assert(
    replacedDoc.layers.find((layer) => layer.id === placedLayer!.id)?.placed?.sourceName ===
      'smoke-green.png',
    'replace placed contents keeps transform',
  );
  const stackDoc = await caller.loadIntoStack({
    files: [
      { name: 'wide.png', dataBase64: await solidPng(80, 40, 255, 0, 0) },
      { name: 'tall.png', dataBase64: await solidPng(40, 90, 0, 0, 255) },
    ],
  });
  assert(
    stackDoc.width === 80 && stackDoc.height === 90 && stackDoc.layers.length === 2,
    'load files into stack',
  );
  const pasted = await caller.pasteClipboardImage({
    id: rawDoc.id,
    dataBase64: await solidPng(10, 10, 1, 2, 3),
    policy: 'ask',
  });
  assert(pasted.decision.action === 'assume-working', 'clipboard paste profile assumption');
  const dialog = await caller.pasteClipboardImage({
    id: rawDoc.id,
    dataBase64: await solidPng(10, 10, 1, 2, 3),
    policy: 'ask',
    embeddedProfile: 'Adobe RGB (1998)',
  });
  assert(dialog.decision.action === 'needs-dialog', 'clipboard profile mismatch asks');
  // Slice 24: error, empty & edge states (§39)
  const edgeCatalogue = await caller.edgeCatalogue();
  assert(
    edgeCatalogue.summary.cases >= 23 && edgeCatalogue.summary.handled >= 23,
    'edge-state catalogue',
  );
  const edgeSearch = await caller.edgeCatalogue({ query: 'truncated' });
  assert(
    edgeSearch.cases.some((edgeCase) => edgeCase.id === 'corrupt-psd'),
    'edge-state catalogue search',
  );
  const edgeResults = await caller.verifyEdgeStates();
  assert(edgeResults.passed === edgeResults.total, 'every edge state passes fixture verification');
  const corruptProbe = await caller.edgeProbe({ id: 'corrupt-psd' });
  assert(corruptProbe.pass, 'single edge probe evidence');
  const health = await caller.documentHealth({ id: rawDoc.id });
  assert(
    health.layersChecked >= developed.layers.length && Array.isArray(health.findings),
    'document health report',
  );
  const refused = await caller.recoverOpen({
    name: 'broken.psd',
    dataBase64: Buffer.from('not a psd, honestly not').toString('base64'),
  });
  assert(
    refused.doc === null && refused.diagnosis.verdict === 'refuse',
    'recover-open refuses garbage plainly',
  );
  const conflict = await caller.conflictPlan({ id: rawDoc.id, otherId: stackDoc.id });
  assert(conflict.choices.length === 4, 'conflict plan choices');
  // Slice 25: print & prepress verification (§40)
  const prepressCatalogue = await caller.prepressCatalogue();
  assert(prepressCatalogue.summary.cases >= 11, 'prepress catalogue');
  const prepressSearch = await caller.prepressCatalogue({ query: 'halftone' });
  assert(
    prepressSearch.cases.some((item) => item.id === 'halftone-screen'),
    'prepress catalogue search',
  );
  const prepressResults = await caller.verifyPrepress();
  assert(prepressResults.passed === prepressResults.total, 'every prepress check passes');
  const prepressProbe = await caller.prepressProbe({ id: 'pdfx-output-intent' });
  assert(prepressProbe.pass, 'single prepress probe evidence');
  const prepressReport = await caller.prepressReport({ id: rawDoc.id, inkLimitPct: 300 });
  assert(prepressReport.plates.length >= 4, 'prepress separations report');
  const halftone = await caller.halftonePlate({
    id: rawDoc.id,
    channel: 'black',
    frequencyLpi: 150,
    angleDeg: 45,
    shape: 'round',
  });
  assert(halftone.pngBase64.length > 100, 'halftone plate renders');
  const trap = await caller.trapPreview({ id: rawDoc.id, widthPt: 0.25 });
  assert(trap.pngBase64.length > 100, 'trap preview renders');
  const pdfx = await caller.exportPdfX({ id: rawDoc.id, outputIntent: 'FOGRA39' });
  assert(pdfx.validation.failed === 0, 'PDF/X export validates');
  const validated = await caller.validatePdf({ dataBase64: pdfx.dataBase64 });
  assert(validated.facts.outputIntent === 'FOGRA39', 'validatePdf reads output intent');
  // Slice 26: additional detail verification (§41)
  const detailCatalogue = await caller.detailCatalogue();
  assert(detailCatalogue.summary.cases >= 20, 'detail catalogue');
  const detailSearch = await caller.detailCatalogue({ query: 'colour table' });
  assert(
    detailSearch.cases.some((item) => item.id === 'colour-table'),
    'detail catalogue search',
  );
  const detailResults = await caller.verifyDetail();
  assert(detailResults.passed === detailResults.total, 'every detail check passes');
  const detailProbe = await caller.detailProbe({ id: 'composer-hyphenation' });
  assert(detailProbe.pass, 'single detail probe evidence');
  const detailReport = await caller.detailReport({ id: rawDoc.id });
  assert(detailReport.paletteSize > 0, 'detail report extracts colour table');
  assert(detailReport.proofs.length === 3, 'detail report colour-blind proofs');
  const detailProof = await caller.detailProofPreview({ id: rawDoc.id, preset: 'protanopia' });
  assert(detailProof.pngBase64.length > 100, 'detail proof preview renders');
  const act = await caller.exportColourTable({ id: rawDoc.id });
  const actBack = await caller.importColourTable({ dataBase64: act.dataBase64 });
  assert(actBack.colours === act.colours, '.act export/import round-trip');
  const shape = await caller.shapeExport({
    kind: 'star',
    x: 0,
    y: 0,
    width: 80,
    height: 80,
    sides: 5,
    starRatio: 0.5,
    fill: '#3366cc',
  });
  assert(shape.svg.includes('<polygon'), 'shape SVG export');
  assert(shape.css.includes('background: #3366cc'), 'shape CSS export');
  const pastedSvg = await caller.parseSvgPaste({
    svg: '<svg><rect x="0" y="0" width="10" height="10"/></svg>',
  });
  assert(pastedSvg.placement === 'shape', 'paste SVG placement');
  // Slice 27: interactive surfaces & session verification (§42)
  const interactiveCatalogue = await caller.interactiveCatalogue();
  assert(interactiveCatalogue.summary.cases >= 14, 'interactive catalogue');
  const interactiveSearch = await caller.interactiveCatalogue({ query: 'mixer' });
  assert(
    interactiveSearch.cases.some((item) => item.id === 'mixer-brush'),
    'interactive catalogue search',
  );
  const interactiveResults = await caller.verifyInteractive();
  assert(interactiveResults.passed === interactiveResults.total, 'every interactive check passes');
  const interactiveProbe = await caller.interactiveProbe({ id: 'autosave-export-session' });
  assert(interactiveProbe.pass, 'single interactive probe evidence');
  const interactiveReport = await caller.interactiveReport({ id: rawDoc.id });
  assert(interactiveReport.sampling.maskPngBase64.length > 100, 'sampling mask renders');
  assert(interactiveReport.announcements.length === 3, 'announcements in three locales');
  assert(interactiveReport.keyboard.ok, 'keyboard-only task script');
  const mixer = await caller.mixerStroke({ id: rawDoc.id, wet: 0.5, mix: 0.5, flow: 0.8 });
  assert(mixer.pngBase64.length > 100, 'mixer stroke preview renders');
  // Slice 28: metadata & File Info verification (§43)
  const metadataCatalogue = await caller.metadataCatalogue();
  assert(metadataCatalogue.summary.cases >= 12, 'metadata catalogue');
  const metadataSearch = await caller.metadataCatalogue({ query: 'gps' });
  assert(
    metadataSearch.cases.some((item) => item.id === 'exif-gps'),
    'metadata catalogue search',
  );
  const metadataResults = await caller.verifyMetadata();
  assert(metadataResults.passed === metadataResults.total, 'every metadata check passes');
  const metadataProbe = await caller.metadataProbe({ id: 'export-policy' });
  assert(metadataProbe.pass, 'single metadata probe evidence');
  const metadataReport = await caller.metadataReport({ id: rawDoc.id });
  assert(metadataReport.xmp.includes('<x:xmpmeta'), 'metadata report XMP packet');
  assert(metadataReport.policies.length === 4, 'metadata policy previews');
  const metadataExport = await caller.exportWithMetadata({
    id: rawDoc.id,
    format: 'jpeg',
    policy: 'all',
  });
  assert(metadataExport.bytes > 100, 'export with metadata renders');
  const reparsed = await caller.parseMetadata({ base64: metadataExport.base64 });
  assert(reparsed.container === 'jpeg', 'exported JPEG sniffed');
  assert(reparsed.info?.title === metadataExport.embeddedTitle, 'embedded title round-trips');
  const metadataStripped = await caller.exportWithMetadata({
    id: rawDoc.id,
    format: 'png',
    policy: 'none',
  });
  const strippedParsed = await caller.parseMetadata({ base64: metadataStripped.base64 });
  assert(strippedParsed.info === null, 'policy none strips metadata');
  // Slice 29: colour management & ICC verification (§44)
  const colourCatalogue = await caller.colourCatalogue();
  assert(colourCatalogue.summary.total >= 12, 'colour catalogue');
  const colourSearch = await caller.colourCatalogue({ query: 'gamut' });
  assert(
    colourSearch.cases.some((item) => item.id === 'gamut-warning'),
    'colour catalogue search',
  );
  const colourResults = await caller.verifyColour();
  assert(colourResults.passed === colourResults.total, 'every colour check passes');
  const colourProbe = await caller.colourProbe({ id: 'assign-convert' });
  assert(colourProbe.pass, 'single colour probe evidence');
  const colourReport = await caller.colourReport({ id: rawDoc.id });
  assert(colourReport.profile?.name === 'sRGB IEC61966-2.1', 'colour report profile');
  assert(colourReport.proofPresets.length === 8, 'proof presets');
  const colourExport = await caller.exportWithProfile({
    id: rawDoc.id,
    format: 'png',
    space: 'adobe-rgb',
  });
  assert(colourExport.embeddedName === 'Adobe RGB (1998)', 'ICC embedded in PNG export');
  const profileParsed = await caller.parseProfile({ base64: colourExport.base64 });
  assert(profileParsed.container === 'png', 'exported PNG sniffed');
  assert(profileParsed.profile?.name === 'Adobe RGB (1998)', 'embedded ICC round-trips');
  // Slice 30: selection & masking verification (§45)
  const selectionCatalogue = await caller.selectionCatalogue();
  assert(selectionCatalogue.summary.total >= 12, 'selection catalogue');
  const selectionSearch = await caller.selectionCatalogue({ query: 'marching' });
  assert(
    selectionSearch.cases.some((item) => item.id === 'marching-ants'),
    'selection catalogue search',
  );
  const selectionResults = await caller.verifySelection();
  assert(selectionResults.passed === selectionResults.total, 'every selection check passes');
  const selectionProbe = await caller.selectionProbe({ id: 'selection-algebra' });
  assert(selectionProbe.pass, 'single selection probe evidence');
  const selectionReport = await caller.selectionReport({ id: rawDoc.id });
  assert(selectionReport.width > 0, 'selection report over real document');
  assert(selectionReport.ranges.focusCoverage >= 0, 'focus range readout');
  const refined = await caller.refineSelection({
    id: rawDoc.id,
    radius: 4,
    smartRadius: true,
    contrast: 0.2,
    shiftEdge: 0,
    feather: 0,
  });
  assert(refined.previewPngBase64.length > 100, 'refine preview PNG');
  // Slice 31: layers & compositing verification (§46)
  const layersCatalogue = await caller.layersCatalogue();
  assert(layersCatalogue.summary.total >= 12, 'layers catalogue');
  const layersSearch = await caller.layersCatalogue({ query: 'knockout' });
  assert(
    layersSearch.cases.some((item) => item.id === 'knockout'),
    'layers catalogue search',
  );
  const layersResults = await caller.verifyLayers();
  assert(layersResults.passed === layersResults.total, 'every layers check passes');
  const layersProbe = await caller.layersProbe({ id: 'blend-modes' });
  assert(layersProbe.pass, 'single layers probe evidence');
  const layersReport = await caller.layersReport({ id: rawDoc.id });
  assert(layersReport.layers > 0, 'layers report over real document');
  const blendPreview = await caller.blendPreview({
    id: rawDoc.id,
    mode: 'multiply',
    opacity: 0.6,
    color: { r: 64, g: 128, b: 255 },
  });
  assert(blendPreview.previewPngBase64.length > 100, 'blend preview PNG');
  // Slice 32: transform & warp verification (§47)
  const transformCatalogue = await caller.transformCatalogue();
  assert(transformCatalogue.summary.total >= 12, 'transform catalogue');
  const transformSearch = await caller.transformCatalogue({ query: 'puppet' });
  assert(
    transformSearch.cases.some((item) => item.id === 'puppet-pins'),
    'transform catalogue search',
  );
  const transformResults = await caller.verifyTransform();
  assert(transformResults.passed === transformResults.total, 'every transform check passes');
  const transformProbe = await caller.transformProbe({ id: 'warp-presets' });
  assert(transformProbe.pass, 'single transform probe evidence');
  const transformReport = await caller.transformReport({ id: rawDoc.id });
  assert(transformReport.width > 0, 'transform report over real document');
  const warpPreview = await caller.warpPreview({ id: rawDoc.id, preset: 'bulge', bend: 0.6 });
  assert(warpPreview.previewPngBase64.length > 100, 'warp preview PNG');
  // Slice 33: type & shape verification (§48)
  const typeShapeCatalogue = await caller.typeShapeCatalogue();
  assert(typeShapeCatalogue.summary.total >= 12, 'type/shape catalogue');
  const typeShapeSearch = await caller.typeShapeCatalogue({ query: 'hyphenation' });
  assert(
    typeShapeSearch.cases.some((item) => item.id === 'hyphenation'),
    'type/shape catalogue search',
  );
  const typeShapeResults = await caller.verifyTypeShape();
  assert(typeShapeResults.passed === typeShapeResults.total, 'every type/shape check passes');
  const typeShapeProbe = await caller.typeShapeProbe({ id: 'path-operations' });
  assert(typeShapeProbe.pass, 'single type/shape probe evidence');
  const typeShapeReport = await caller.typeShapeReport({ id: rawDoc.id });
  assert(typeShapeReport.width > 0, 'type/shape report over real document');
  const typeShapePreview = await caller.typeShapePreview({
    id: rawDoc.id,
    shape: 'star',
    warp: 'arc',
    bend: 40,
  });
  assert(typeShapePreview.shapePngBase64.length > 100, 'shape preview PNG');
  assert(typeShapePreview.textPngBase64.length > 100, 'warped text preview PNG');
  // Slice 34: painting & brush verification (§49)
  const paintingCatalogue = await caller.paintingCatalogue();
  assert(paintingCatalogue.summary.total >= 12, 'painting catalogue');
  const paintingSearch = await caller.paintingCatalogue({ query: 'symmetry' });
  assert(
    paintingSearch.cases.some((item) => item.id === 'symmetry'),
    'painting catalogue search',
  );
  const paintingResults = await caller.verifyPainting();
  assert(paintingResults.passed === paintingResults.total, 'every painting check passes');
  const paintingProbe = await caller.paintingProbe({ id: 'mixer-brush' });
  assert(paintingProbe.pass, 'single painting probe evidence');
  const paintingReport = await caller.paintingReport({ id: rawDoc.id });
  assert(paintingReport.width > 0, 'painting report over real document');
  const paintingPreview = await caller.paintingPreview({
    id: rawDoc.id,
    symmetry: 'mandala',
    hardness: 0.6,
    size: 36,
  });
  assert(paintingPreview.previewPngBase64.length > 100, 'painting preview PNG');
  assert(paintingPreview.stamped > paintingPreview.dabs, 'symmetry stamps multiply dabs');
  // Slice 35: adjustments & tone verification (§50)
  const adjustmentsCatalogue = await caller.adjustmentsCatalogue();
  assert(adjustmentsCatalogue.summary.total >= 12, 'adjustments catalogue');
  const adjustmentsSearch = await caller.adjustmentsCatalogue({ query: 'curves' });
  assert(
    adjustmentsSearch.cases.some((item) => item.id === 'curves'),
    'adjustments catalogue search',
  );
  const adjustmentsResults = await caller.verifyAdjustments();
  assert(adjustmentsResults.passed === adjustmentsResults.total, 'every adjustments check passes');
  const adjustmentsProbe = await caller.adjustmentsProbe({ id: 'levels' });
  assert(adjustmentsProbe.pass, 'single adjustments probe evidence');
  const adjustmentsReport = await caller.adjustmentsReport({ id: rawDoc.id });
  assert(adjustmentsReport.width > 0, 'adjustments report over real document');
  const adjustmentsPreview = await caller.adjustmentsPreview({
    id: rawDoc.id,
    adjustment: 'curves',
    amount: 40,
  });
  assert(adjustmentsPreview.previewPngBase64.length > 100, 'adjustments preview PNG');
  assert(
    adjustmentsPreview.meanAfter > adjustmentsPreview.meanBefore,
    'curves lift mean luminance',
  );
  // Slice 36: retouching & repair verification (§51)
  const retouchCatalogue = await caller.retouchCatalogue();
  assert(retouchCatalogue.summary.total >= 12, 'retouch catalogue');
  const retouchSearch = await caller.retouchCatalogue({ query: 'clone' });
  assert(
    retouchSearch.cases.some((item) => item.id === 'clone-stamp'),
    'retouch catalogue search',
  );
  const retouchResults = await caller.verifyRetouch();
  assert(retouchResults.passed === retouchResults.total, 'every retouch check passes');
  const retouchProbe = await caller.retouchProbe({ id: 'clone-stamp' });
  assert(retouchProbe.pass, 'single retouch probe evidence');
  const retouchReport = await caller.retouchReport({ id: rawDoc.id });
  assert(retouchReport.width > 0, 'retouch report over real document');
  const retouchPreview = await caller.retouchPreview({
    id: rawDoc.id,
    tool: 'dodge',
    amount: 50,
  });
  assert(retouchPreview.previewPngBase64.length > 100, 'retouch preview PNG');
  assert(retouchPreview.meanAfter > retouchPreview.meanBefore, 'dodge lifts mean luminance');
  // Slice 37: history, undo & snapshots verification (§52)
  const historyCatalogue = await caller.historyCatalogue();
  assert(historyCatalogue.summary.total >= 12, 'history catalogue');
  const historySearch = await caller.historyCatalogue({ query: 'snapshot' });
  assert(
    historySearch.cases.some((item) => item.id === 'snapshot-kinds'),
    'history catalogue search',
  );
  const historyResults = await caller.verifyHistory();
  assert(historyResults.passed === historyResults.total, 'every history check passes');
  const historyProbe = await caller.historyProbe({ id: 'non-linear-branch' });
  assert(historyProbe.pass, 'single history probe evidence');
  const historyReport = await caller.historyReport({ id: rawDoc.id });
  assert(historyReport.width > 0, 'history report over real document');
  const historyPreview = await caller.historyPreview({
    id: rawDoc.id,
    steps: -2,
    nonLinear: true,
  });
  assert(historyPreview.previewPngBase64.length > 100, 'history preview PNG');
  assert(historyPreview.futureStates === 2, 'non-linear branch keeps redo states');
  const historyLinear = await caller.historyPreview({
    id: rawDoc.id,
    steps: -2,
    nonLinear: false,
  });
  assert(historyLinear.futureStates === 0, 'linear branch clears redo states');
  // Slice 35: generators & asset export (§1)
  const generatorCatalogue = await caller.generatorCatalogue();
  assert(generatorCatalogue.summary.cases === 10, 'generator catalogue');
  const genDoc = await caller.create({
    name: 'gen-fixture',
    width: 40,
    height: 30,
    background: 'color',
    backgroundColor: { r: 200, g: 80, b: 40 },
  });
  await caller.updateLayer({
    id: genDoc.id,
    layerId: genDoc.layers[0]!.id,
    name: 'hero.png, 200% web/hero.jpg-80, icon.png8',
  });
  const genPlan = await caller.generatorPlan({ id: genDoc.id });
  assert(genPlan.assets.length === 3, 'generator plan parses layer-name assets');
  assert(genPlan.state.folderName === 'gen-fixture-assets', 'default assets folder');
  const genRun = await caller.runGenerators({ id: genDoc.id });
  assert('files' in genRun && genRun.files.length === 3, 'generators write assets');
  assert('errors' in genRun && genRun.errors.length === 0, 'generator run has no errors');
  const heroPng = 'files' in genRun ? genRun.files.find((f) => f.path === 'hero.png') : undefined;
  assert(heroPng && heroPng.width === 40 && heroPng.bytes > 50, 'hero.png at 1x');
  const heroJpg =
    'files' in genRun ? genRun.files.find((f) => f.path === 'web/hero.jpg') : undefined;
  assert(heroJpg && heroJpg.width === 80, '200% subfolder jpeg at 2x');
  const genEnabled = await caller.setGeneratorsEnabled({ id: genDoc.id, enabled: true });
  assert(genEnabled.state.enabled, 'generators enabled per document');
  const layersOut = await caller.exportLayersToFiles({
    id: genDoc.id,
    settings: { format: 'jpeg', quality: 80, trim: true, metadata: 'copyright' },
  });
  assert('files' in layersOut && layersOut.files.length >= 1, 'export layers to files');
  await caller.createComp({ id: genDoc.id, name: 'Comp A' });
  const compsPdf = await caller.exportLayerComps({ id: genDoc.id, toPdf: true });
  assert('pages' in compsPdf && compsPdf.pages === 1, 'layer comps to PDF');
  const quick = await caller.quickExport({
    id: genDoc.id,
    settings: { format: 'jpeg', quality: 75 },
    location: 'assets-folder',
  });
  assert(quick.settings.format === 'jpeg' && quick.files.length === 1, 'quick export remembered');
  const exportAsPng = await caller.exportAs({
    id: genDoc.id,
    settings: {
      format: 'png',
      scale: 0.5,
      suffix: '@half',
      metadata: 'all',
      colourSpace: 'adobe-rgb',
    },
  });
  assert(
    exportAsPng.width === 20 && exportAsPng.name.endsWith('@half.png'),
    'export as scaled png',
  );
  const pngBytes = Buffer.from(exportAsPng.base64, 'base64');
  assert(pngBytes[0] === 137 && pngBytes[1] === 80, 'export as PNG magic bytes');
  const reparsedGen = await caller.parseMetadata({ base64: exportAsPng.base64 });
  assert(reparsedGen.container === 'png', 'export as metadata re-parses');
  const profileGen = await caller.parseProfile({ base64: exportAsPng.base64 });
  assert(profileGen.profile?.name === 'Adobe RGB (1998)', 'export as ICC embed re-parses');
  let svgStatus = false;
  try {
    await caller.exportAs({ id: genDoc.id, settings: { format: 'svg' } });
  } catch {
    svgStatus = true;
  }
  assert(svgStatus, 'SVG export is honest status, not raster-in-SVG');
  const hooks = await caller.generatorHooks({
    hooks: [{ id: 'q70', stage: 'before-encode', action: 'set-quality', value: '70' }],
  });
  assert(hooks.hooks.length === 1, 'generator pipeline hook registered');
  await caller.generatorHooks({ hooks: [] });
  // Slice 38: export extras (§1) — LUT, package, paths
  const extrasCatalogue = await caller.exportExtrasCatalogue();
  assert(extrasCatalogue.summary.cases === 6, 'export extras catalogue');
  assert(
    extrasCatalogue.cases.find((c) => c.id === 'lut-look-icc')?.status === 'partial',
    '.look honest status',
  );
  await caller.addAdjustmentLayer({ id: genDoc.id, type: 'invert', params: {} });
  const lut = await caller.exportColourLookup({ id: genDoc.id, format: 'cube', size: 2 });
  const lutText = Buffer.from(lut.base64, 'base64').toString('utf8');
  assert(lut.entries === 8 && lutText.includes('LUT_3D_SIZE 2'), 'cube LUT baked');
  assert(lutText.includes('1.000000 1.000000 1.000000'), 'invert LUT maps black to white');
  const lut3dl = await caller.exportColourLookup({ id: genDoc.id, format: '3dl', size: 2 });
  assert(
    Buffer.from(lut3dl.base64, 'base64').toString('utf8').includes('4095 4095 4095'),
    '3dl LUT baked',
  );
  await caller.savePath({
    id: genDoc.id,
    name: 'Smoke outline',
    path: {
      closed: true,
      points: [
        { x: 2, y: 2, outX: 12, outY: 2 },
        { x: 38, y: 2, inX: 28, inY: 2 },
        { x: 38, y: 28 },
      ],
    },
  });
  const pathsAi = await caller.exportPaths({ id: genDoc.id, format: 'ai' });
  assert(
    Buffer.from(pathsAi.base64, 'base64').subarray(0, 4).toString() === '%PDF',
    'paths .ai is PDF-compatible',
  );
  const pathsEps = await caller.exportPaths({ id: genDoc.id, format: 'eps' });
  assert(
    Buffer.from(pathsEps.base64, 'base64').toString('utf8').includes('curveto'),
    'paths EPS has curves',
  );
  const packaged = await caller.packageDocument({ id: genDoc.id });
  assert(packaged.files.includes('package-manifest.txt'), 'package manifest written');
  assert(packaged.files.includes('fonts-report.txt'), 'package fonts report written');
  assert(packaged.errors.length === 0, 'package has no errors');
}

// MCP projection: slice-5+6+7 procedures become dockflow_image_* tools.
const { appRouter } = await import('../../packages/server/src/trpc');
const { buildToolRegistry } = await import('../../packages/server/src/mcp/build-tool-registry');
const imageTools = buildToolRegistry(appRouter).filter((tool) =>
  tool.name.startsWith('dockflow_image_'),
);
for (const name of [
  'dockflow_image_convertMode',
  'dockflow_image_convertProfile',
  'dockflow_image_proofPreview',
  'dockflow_image_saveForWeb',
  'dockflow_image_exportPdf',
  'dockflow_image_runAction',
  'dockflow_image_batchExport',
  'dockflow_image_addTextLayer',
  'dockflow_image_updateText',
  'dockflow_image_addShapeLayer',
  'dockflow_image_addFrameLayer',
  'dockflow_image_fonts',
  'dockflow_image_glyphs',
  'dockflow_image_savePath',
  'dockflow_image_strokePath',
  'dockflow_image_selectionToPath',
  'dockflow_image_rawDevelop',
  'dockflow_image_rawPresets',
  'dockflow_image_rawSnapshot',
  'dockflow_image_rawExportXmp',
  'dockflow_image_importRaw',
  'dockflow_image_metadataCatalogue',
  'dockflow_image_verifyMetadata',
  'dockflow_image_metadataReport',
  'dockflow_image_exportWithMetadata',
  'dockflow_image_parseMetadata',
  'dockflow_image_mergeHdr',
  'dockflow_image_photomerge',
  'dockflow_image_focusStack',
  'dockflow_image_stackStatistics',
  'dockflow_image_aiModels',
  'dockflow_image_historyState',
  'dockflow_image_historyJump',
  'dockflow_image_createSnapshot',
  'dockflow_image_restoreSnapshot',
  'dockflow_image_historyBrush',
  'dockflow_image_setMeasurementScale',
  'dockflow_image_addColorSampler',
  'dockflow_image_samplerReadouts',
  'dockflow_image_createCountGroup',
  'dockflow_image_measureDistance',
  'dockflow_image_measureSelection',
  'dockflow_image_measurementLog',
  'dockflow_image_windowLevel',
  'dockflow_image_timelineState',
  'dockflow_image_createFrameAnimation',
  'dockflow_image_tweenFrames',
  'dockflow_image_framePreview',
  'dockflow_image_addVideoClip',
  'dockflow_image_importVideo',
  'dockflow_image_splitClipAt',
  'dockflow_image_setKeyframe',
  'dockflow_image_setAudioTrack',
  'dockflow_image_exportGif',
  'dockflow_image_exportVideo',
  'dockflow_image_normalMapLayer',
  'dockflow_image_heightfieldObj',
  'dockflow_image_defineVariable',
  'dockflow_image_importDataSets',
  'dockflow_image_applyDataSet',
  'dockflow_image_exportDataSets',
  'dockflow_image_automationState',
  'dockflow_image_saveAutomation',
  'dockflow_image_playAction',
  'dockflow_image_exportActionSet',
  'dockflow_image_importActionSet',
  'dockflow_image_batchProcess',
  'dockflow_image_runDroplet',
  'dockflow_image_runScript',
  'dockflow_image_triggerScriptEvent',
  'dockflow_image_registerPlugin',
  'dockflow_image_runPlugin',
  'dockflow_image_contactSheet',
  'dockflow_image_picturePackage',
  'dockflow_image_pdfPresentation',
  'dockflow_image_workspaceState',
  'dockflow_image_setActiveWorkspace',
  'dockflow_image_saveWorkspace',
  'dockflow_image_deleteWorkspace',
  'dockflow_image_resetWorkspace',
  'dockflow_image_toggleWorkspacePanel',
  'dockflow_image_setWorkspaceFlags',
  'dockflow_image_saveMenuCustomisation',
  'dockflow_image_saveShortcutSet',
  'dockflow_image_exportShortcutSet',
  'dockflow_image_importShortcutSet',
  'dockflow_image_preferences',
  'dockflow_image_savePreferences',
  'dockflow_image_resetPreferences',
  'dockflow_image_performanceReadout',
  'dockflow_image_homeScreen',
  'dockflow_image_convertUnits',
  'dockflow_image_rulerTicks',
  'dockflow_image_simulateColourVision',
  'dockflow_image_collaborationState',
  'dockflow_image_inviteToEdit',
  'dockflow_image_respondToInvite',
  'dockflow_image_revokeInvite',
  'dockflow_image_createShareLink',
  'dockflow_image_revokeShareLink',
  'dockflow_image_redeemShareLink',
  'dockflow_image_sharedWithMe',
  'dockflow_image_addComment',
  'dockflow_image_replyComment',
  'dockflow_image_resolveComment',
  'dockflow_image_deleteComment',
  'dockflow_image_presenceHeartbeat',
  'dockflow_image_acquireEditLock',
  'dockflow_image_releaseEditLock',
  'dockflow_image_cloudDocument',
  'dockflow_image_saveCloudVersion',
  'dockflow_image_restoreCloudVersion',
  'dockflow_image_deleteCloudVersion',
  'dockflow_image_queueOfflineOperation',
  'dockflow_image_flushOfflineQueue',
  'dockflow_image_setOfflineMode',
  'dockflow_image_shareLibrary',
  'dockflow_image_sharedLibraries',
  'dockflow_image_documentFonts',
  'dockflow_image_activateFont',
  'dockflow_image_searchStock',
  'dockflow_image_stockPreview',
  'dockflow_image_placeStock',
  'dockflow_image_licenseStock',
  'dockflow_image_stockLicenseStatus',
  'dockflow_image_teamWorkspace',
  'dockflow_image_webCompanionStatus',
  'dockflow_image_accessibilityPrefs',
  'dockflow_image_saveAccessibilityPrefs',
  'dockflow_image_keyboardCommands',
  'dockflow_image_nextFocusRegion',
  'dockflow_image_describeDocument',
  'dockflow_image_setAltText',
  'dockflow_image_announceLayer',
  'dockflow_image_contrastCheck',
  'dockflow_image_highContrastPalette',
  'dockflow_image_localeFormat',
  'dockflow_image_toolTooltip',
  'dockflow_image_rtlPlan',
  'dockflow_image_formatCatalogue',
  'dockflow_image_detectFormat',
  'dockflow_image_exportFormat',
  'dockflow_image_importFormat',
  'dockflow_image_fidelityReport',
  'dockflow_image_exportSwatches',
  'dockflow_image_importSwatches',
  'dockflow_image_exportCubeLut',
  'dockflow_image_applyCubeLut',
  'dockflow_image_clipboardPlan',
  'dockflow_image_dropPlan',
  'dockflow_image_copyLayerToDocument',
  'dockflow_image_engineReport',
  'dockflow_image_renderTile',
  'dockflow_image_dirtyTiles',
  'dockflow_image_renderMip',
  'dockflow_image_documentChecksum',
  'dockflow_image_journal',
  'dockflow_image_recordJournal',
  'dockflow_image_backgroundExport',
  'dockflow_image_engineJobs',
  'dockflow_image_cancelEngineJob',
  'dockflow_image_engineJobResult',
  'dockflow_image_menuCatalogue',
  'dockflow_image_shortcutCatalogue',
  'dockflow_image_validateShortcutSet',
  'dockflow_image_cycleTool',
  'dockflow_image_numberKeyPercent',
  'dockflow_image_cycleBlendMode',
  'dockflow_image_blendModeForLetter',
  'dockflow_image_toolOptionsCatalogue',
  'dockflow_image_toolOptionsState',
  'dockflow_image_saveToolOptions',
  'dockflow_image_resetToolOptions',
  'dockflow_image_toolBehaviour',
  'dockflow_image_dialogCatalogue',
  'dockflow_image_imageSizeEstimate',
  'dockflow_image_presetLibrary',
  'dockflow_image_presetManager',
  'dockflow_image_resolutionPlan',
  'dockflow_image_presetCatalogue',
  'dockflow_image_presetContentState',
  'dockflow_image_presetContentOp',
  'dockflow_image_exportPresetFile',
  'dockflow_image_importPresetFile',
  'dockflow_image_presetApplyPlan',
  'dockflow_image_sampleContent',
  'dockflow_image_openSample',
  'dockflow_image_toolInventory',
  'dockflow_image_verifyTools',
  'dockflow_image_toolProbe',
  'dockflow_image_verificationCatalogue',
  'dockflow_image_verifyMatrices',
  'dockflow_image_filterCatalogue',
  'dockflow_image_verifyFilters',
  'dockflow_image_filterProbe',
  'dockflow_image_rawPanelCatalogue',
  'dockflow_image_verifyRawPanels',
  'dockflow_image_rawPanelProbe',
  'dockflow_image_rawHistogram',
  'dockflow_image_scriptApiCatalogue',
  'dockflow_image_verifyScriptApi',
  'dockflow_image_scriptApiProbe',
  'dockflow_image_pluginLifecycle',
  'dockflow_image_importCatalogue',
  'dockflow_image_verifyImport',
  'dockflow_image_importProbe',
  'dockflow_image_placeImage',
  'dockflow_image_replacePlacedContents',
  'dockflow_image_loadIntoStack',
  'dockflow_image_pasteClipboardImage',
  'dockflow_image_importImageFromUrl',
  'dockflow_image_videoFramesToLayers',
  'dockflow_image_edgeCatalogue',
  'dockflow_image_verifyEdgeStates',
  'dockflow_image_edgeProbe',
  'dockflow_image_documentHealth',
  'dockflow_image_recoverOpen',
  'dockflow_image_conflictPlan',
  'dockflow_image_prepressCatalogue',
  'dockflow_image_verifyPrepress',
  'dockflow_image_prepressProbe',
  'dockflow_image_prepressReport',
  'dockflow_image_halftonePlate',
  'dockflow_image_trapPreview',
  'dockflow_image_exportPdfX',
  'dockflow_image_validatePdf',
  'dockflow_image_detailCatalogue',
  'dockflow_image_verifyDetail',
  'dockflow_image_detailProbe',
  'dockflow_image_detailReport',
  'dockflow_image_detailProofPreview',
  'dockflow_image_exportColourTable',
  'dockflow_image_importColourTable',
  'dockflow_image_shapeExport',
  'dockflow_image_parseSvgPaste',
  'dockflow_image_interactiveCatalogue',
  'dockflow_image_verifyInteractive',
  'dockflow_image_interactiveProbe',
  'dockflow_image_interactiveReport',
  'dockflow_image_mixerStroke',
  'dockflow_image_generatorCatalogue',
  'dockflow_image_generatorPlan',
  'dockflow_image_setGeneratorsEnabled',
  'dockflow_image_runGenerators',
  'dockflow_image_exportLayersToFiles',
  'dockflow_image_exportArtboards',
  'dockflow_image_exportLayerComps',
  'dockflow_image_quickExport',
  'dockflow_image_exportAs',
  'dockflow_image_generatorHooks',
  'dockflow_image_exportExtrasCatalogue',
  'dockflow_image_exportColourLookup',
  'dockflow_image_packageDocument',
  'dockflow_image_exportPaths',
])
  assert(
    imageTools.some((tool) => tool.name === name),
    `MCP tool ${name} projected`,
  );
console.log('image-smoke: all ok');
