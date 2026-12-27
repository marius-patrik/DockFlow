import sharp from 'sharp';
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
} from '../src/server/image-core';
import {
  applyFilterToLayer,
  applyRetouchStroke,
  contentAwareFillLayer,
  patchLayer,
} from '../src/server/image-filters';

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
console.log('image-smoke: all ok');
