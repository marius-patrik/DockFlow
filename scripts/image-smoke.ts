import sharp from 'sharp';
import {
  addLayerMask,
  adjustLayer,
  applyBrushStroke,
  applyLayerMask,
  createDocument,
  cropDocument,
  duplicateLayer,
  exportImage,
  exportPng,
  fillLayer,
  gradientFill,
  importImage,
  mergeLayers,
  openPsd,
  resizeCanvas,
  resizeImage,
  rotateDocument,
  sampleColor,
  savePsd,
  trimDocument,
} from '../src/server/image-core';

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
console.log('image-smoke: all ok');
