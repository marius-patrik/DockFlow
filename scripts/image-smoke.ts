import sharp from 'sharp';
import {
  applyBrushStroke,
  createDocument,
  exportPng,
  importImage,
  openPsd,
  savePsd,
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
console.log('image-smoke: all ok');
