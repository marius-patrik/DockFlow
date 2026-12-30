/**
 * Image slice 32 (§47): server transform engine — live document
 * transform report, warp preview over the real composite,
 * deterministic verification probes per catalogue case.
 * Pure rules live in plugins/image/functions/image-transform.ts.
 */

import { makeRgba, type RgbaImage, rgbaStats } from '@dockflow/plugin-image/functions/image-layers';
import {
  applyHomography,
  applyMatrix,
  composeMatrix,
  contentAwareScaleWidth,
  decomposeMatrix,
  findVerticalSeam,
  flipMatrix,
  homographyFromQuads,
  identityMatrix,
  invertMatrix,
  perspectiveImage,
  puppetSourcePoint,
  referenceAnchor,
  repeatMatrices,
  rotateMatrix,
  scaleMatrix,
  seamEnergy,
  transformedBounds,
  transformImage,
  translateMatrix,
  WARP_PRESETS,
  type WarpPreset,
  warpImage,
  warpSourcePoint,
} from '@dockflow/plugin-image/functions/image-transform';
import sharp from 'sharp';
import { compositeRaw, type ImageDocument } from './image-core';

function rawToRgba(raw: { data: Buffer; width: number; height: number }): RgbaImage {
  const data = new Float32Array(raw.width * raw.height * 4);
  for (let i = 0; i < data.length; i++) data[i] = raw.data[i]! / 255;
  return { width: raw.width, height: raw.height, data };
}

async function rgbaPng(image: RgbaImage): Promise<string> {
  const bytes = new Uint8Array(image.data.length);
  for (let i = 0; i < bytes.length; i++)
    bytes[i] = Math.round(Math.max(0, Math.min(1, image.data[i]!)) * 255);
  const png = await sharp(Buffer.from(bytes), {
    raw: { width: image.width, height: image.height, channels: 4 },
  })
    .png()
    .toBuffer();
  return png.toString('base64');
}

export async function transformReport(doc: ImageDocument) {
  const composite = rawToRgba(await compositeRaw(doc));
  let minX = doc.width;
  let minY = doc.height;
  let maxX = -1;
  let maxY = -1;
  let cx = 0;
  let cy = 0;
  let alphaSum = 0;
  for (let y = 0; y < doc.height; y++)
    for (let x = 0; x < doc.width; x++) {
      const a = composite.data[(y * doc.width + x) * 4 + 3]!;
      if (a > 0.001) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
        cx += x * a;
        cy += y * a;
        alphaSum += a;
      }
    }
  return {
    width: doc.width,
    height: doc.height,
    layers: doc.layers.length,
    contentBounds:
      maxX < 0 ? null : { minX, minY, maxX, maxY, width: maxX - minX + 1, height: maxY - minY + 1 },
    centroid: alphaSum === 0 ? null : { x: cx / alphaSum, y: cy / alphaSum },
    composite: rgbaStats(composite),
    warpPresets: [...WARP_PRESETS],
  };
}

export async function warpPreview(doc: ImageDocument, input: { preset: WarpPreset; bend: number }) {
  const composite = rawToRgba(await compositeRaw(doc));
  const warped = warpImage(composite, input.preset, input.bend);
  return {
    preset: input.preset,
    bend: input.bend,
    before: rgbaStats(composite),
    after: rgbaStats(warped),
    previewPngBase64: await rgbaPng(warped),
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

function gradientImage(w: number, h: number): RgbaImage {
  const img = makeRgba(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      img.data[i] = x / Math.max(1, w - 1);
      img.data[i + 1] = y / Math.max(1, h - 1);
      img.data[i + 3] = 1;
    }
  return img;
}

const PROBES: Record<string, () => ProbeResult> = {
  'affine-compose': () => {
    const m = composeMatrix(translateMatrix(3, -2), rotateMatrix(30));
    const inv = invertMatrix(m)!;
    const p = applyMatrix(inv, applyMatrix(m, { x: 7, y: 5 }));
    const singular = invertMatrix(scaleMatrix(0, 1));
    return result(
      'affine-compose',
      near(p.x, 7, 1e-9) && near(p.y, 5, 1e-9) && singular === null,
      `round-trip (${p.x.toFixed(3)},${p.y.toFixed(3)}), singular refused`,
    );
  },
  'reference-point': () => {
    const anchor = referenceAnchor(4, 101, 51);
    const scaled = applyMatrix(scaleMatrix(2, 0.5, anchor), anchor);
    const rotated = applyMatrix(rotateMatrix(45, anchor), anchor);
    return result(
      'reference-point',
      near(anchor.x, 50) && near(anchor.y, 25) && near(scaled.x, 50) && near(rotated.y, 25),
      `centre anchor (${anchor.x},${anchor.y}) fixed under scale+rotate`,
    );
  },
  'numeric-fields': () => {
    const m = composeMatrix(
      translateMatrix(10, 20),
      composeMatrix(rotateMatrix(30), scaleMatrix(1.5, 0.8)),
    );
    const d = decomposeMatrix(m);
    return result(
      'numeric-fields',
      near(d.widthPercent, 150, 1e-6) &&
        near(d.heightPercent, 80, 1e-6) &&
        near(d.angleDegrees, 30, 1e-6) &&
        near(d.x, 10) &&
        near(d.y, 20),
      `W ${d.widthPercent.toFixed(1)}% H ${d.heightPercent.toFixed(1)}% angle ${d.angleDegrees.toFixed(1)}°`,
    );
  },
  resampling: () => {
    const src = gradientImage(9, 9);
    const identity = transformImage(src, identityMatrix(), 9, 9, 'bilinear');
    const shifted = transformImage(src, translateMatrix(1, 0), 9, 9, 'nearest');
    const bicubic = transformImage(src, scaleMatrix(2, 2), 17, 17, 'bicubic');
    const maxDiff = Math.max(...src.data.map((v, i) => Math.abs(v - identity.data[i]!)));
    return result(
      'resampling',
      maxDiff < 1e-6 && near(shifted.data[4]!, 0) && bicubic.width === 17,
      `identity max diff ${maxDiff.toExponential(1)}, nearest shift exact, bicubic 17×17`,
    );
  },
  'flip-rotate-canvas': () => {
    const src = gradientImage(4, 3);
    const flipped = transformImage(src, flipMatrix(true, 4, 3), 4, 3, 'nearest');
    const twice = transformImage(flipped, flipMatrix(true, 4, 3), 4, 3, 'nearest');
    const exact = src.data.every((v, i) => v === twice.data[i]);
    return result(
      'flip-rotate-canvas',
      exact && near(flipped.data[0]!, 1),
      'double flip byte-identical, corner mirrored',
    );
  },
  'perspective-quad': () => {
    const srcQuad = [
      { x: 0, y: 0 },
      { x: 99, y: 0 },
      { x: 99, y: 99 },
      { x: 0, y: 99 },
    ];
    const dstQuad = [
      { x: 10, y: 5 },
      { x: 90, y: 15 },
      { x: 95, y: 90 },
      { x: 5, y: 85 },
    ];
    const h = homographyFromQuads(srcQuad, dstQuad)!;
    const corner = applyHomography(h, srcQuad[2]!);
    const img = perspectiveImage(gradientImage(20, 20), [
      { x: 2, y: 0 },
      { x: 17, y: 2 },
      { x: 19, y: 19 },
      { x: 0, y: 17 },
    ]);
    return result(
      'perspective-quad',
      near(corner.x, 95, 1e-6) && near(corner.y, 90, 1e-6) && img.width === 20,
      `corner lands (${corner.x.toFixed(2)},${corner.y.toFixed(2)})`,
    );
  },
  'warp-presets': () => {
    const identityOk = WARP_PRESETS.every((preset) => {
      const p = warpSourcePoint(preset, 0, 0.3, 0.7);
      return near(p.x, 0.3, 1e-9) && near(p.y, 0.7, 1e-9);
    });
    const arc = warpSourcePoint('arc', 1, 0.5, 0.5);
    return result(
      'warp-presets',
      identityOk && arc.y > 0.5,
      `${WARP_PRESETS.length} presets identity at bend 0, arc centre displaced ${arc.y.toFixed(2)}`,
    );
  },
  'puppet-pins': () => {
    const pins = [
      { from: { x: 50, y: 50 }, to: { x: 70, y: 50 } },
      { from: { x: 0, y: 0 }, to: { x: 0, y: 0 }, fixed: true },
    ];
    const atPin = puppetSourcePoint(pins, { x: 70, y: 50 });
    const atFixed = puppetSourcePoint(pins, { x: 0, y: 0 });
    return result(
      'puppet-pins',
      Math.abs(atPin.x - 50) < 2 && Math.hypot(atFixed.x, atFixed.y) < 2,
      `dragged pin samples (${atPin.x.toFixed(1)},${atPin.y.toFixed(1)}), fixed pin held`,
    );
  },
  'content-aware-scale': () => {
    const src = gradientImage(20, 10);
    // Paint a high-energy vertical stripe; seams should avoid it.
    for (let y = 0; y < 10; y++)
      for (let x = 9; x <= 11; x++) {
        const i = (y * 20 + x) * 4;
        src.data[i] = (x + y) % 2;
        src.data[i + 1] = (x + y + 1) % 2;
      }
    const protect = new Float32Array(20 * 10);
    for (let y = 0; y < 10; y++) for (let x = 8; x <= 12; x++) protect[y * 20 + x] = 1;
    const seam = findVerticalSeam(seamEnergy(src, protect), 20, 10);
    const narrower = contentAwareScaleWidth(src, 15);
    const wider = contentAwareScaleWidth(src, 24);
    return result(
      'content-aware-scale',
      seam.every((x) => x < 8 || x > 12) && narrower.width === 15 && wider.width === 24,
      `seam avoids stripe (x ${Math.min(...seam)}–${Math.max(...seam)}), 20→15 and 20→24`,
    );
  },
  'repeat-transform': () => {
    const copies = repeatMatrices(scaleMatrix(2, 2), 3, { x: 10, y: 0 });
    const p = applyMatrix(copies[2]!, { x: 1, y: 0 });
    return result(
      'repeat-transform',
      copies.length === 3 && near(p.x, 78, 1e-6) && near(p.y, 0, 1e-6),
      `3 copies, last maps (1,0)->(${p.x.toFixed(1)},${p.y.toFixed(1)})`,
    );
  },
  'bounds-crop-reveal': () => {
    const bounds = transformedBounds(rotateMatrix(90, { x: 0, y: 0 }), 101, 51);
    return result(
      'bounds-crop-reveal',
      near(bounds.width, 51, 1e-6) && near(bounds.height, 101, 1e-6),
      `101×51 rotated bounds ${bounds.width.toFixed(0)}×${bounds.height.toFixed(0)}`,
    );
  },
  'live-warp-preview': () => {
    const warped = warpImage(gradientImage(16, 16), 'bulge', 0.8);
    const stats = rgbaStats(warped);
    return result(
      'live-warp-preview',
      warped.width === 16 && stats.coverage > 0.9,
      `bulge preview coverage ${(stats.coverage * 100).toFixed(1)}%`,
    );
  },
};

export function transformProbe(id: string): ProbeResult {
  const probe = PROBES[id];
  if (!probe) throw new Error(`unknown transform case: ${id}`);
  return probe();
}

export function verifyTransform() {
  const results = Object.keys(PROBES).map((id) => transformProbe(id));
  return {
    total: results.length,
    passed: results.filter((r) => r.pass).length,
    results,
  };
}
