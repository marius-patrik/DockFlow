import { describe, expect, test } from 'bun:test';
import sharp from 'sharp';
import {
  adjustLayer,
  applyBrushStroke,
  applyLayerMask,
  createDocument,
  cropDocument,
  exportImage,
  exportPng,
  fillLayer,
  importImage,
  mergeLayers,
  resizeImage,
  rotateDocument,
  transformLayer,
} from '../../../packages/server/src/image-core';
import { pngBitDepth } from '../../../packages/server/src/image-decoders';
import {
  convertLayerBitDepth,
  depth16MasterTiff,
  encodeDepth16,
  isDepth16Image,
  linearToSrgbEncoded,
  masterPixels,
} from '../../../packages/server/src/image-depth';
import {
  applyFilterToLayer,
  applyRetouchStroke,
  contentAwareFillLayer,
  patchLayer,
} from '../../../packages/server/src/image-filters';
import { floatTiff, floatTiffPixels, srgbToLinear } from '../../../packages/server/src/image-hdr';
import { placeIntoDocument } from '../../../packages/server/src/image-import';

/** Genuine 16-bit PNG fixture carrying exactly these samples. */
async function png16(samples: number[], width: number, height: number): Promise<Buffer> {
  const rgba = new Float32Array(samples.length);
  for (let at = 0; at < samples.length; at += 4) {
    for (let channel = 0; channel < 3; channel++)
      rgba[at + channel] = srgbToLinear((samples[at + channel] ?? 0) / 65535);
    rgba[at + 3] = (samples[at + 3] ?? 0) / 65535;
  }
  const bytes = await encodeDepth16(rgba, width, height, 'png');
  // Sharp independently reads the fixture back at full depth.
  expect(await ushortSamples(bytes)).toEqual(samples);
  return bytes;
}

async function ushortSamples(bytes: Buffer): Promise<number[]> {
  const { data } = await sharp(bytes)
    .toColourspace('rgb16')
    .ensureAlpha()
    .raw({ depth: 'ushort' })
    .toBuffer({ resolveWithObject: true });
  return [...new Uint16Array(data.buffer, data.byteOffset, data.byteLength / 2)];
}

/** 3x1 HDR document: pixel 0 above 1, pixel 1 mixed, pixel 2 white. */
async function hdrDoc() {
  const master = floatTiff(3, 1, new Float32Array([4, 0.5, -0.25, 1, 0, 2, 0.25, 1, 1, 1, 1, 1]));
  return importImage('hdr.tiff', master);
}

describe('16-bit depth document model (PLAN 27)', () => {
  test('16-bit PNG opens as a 16-bit document and exports at full depth', async () => {
    const samples = [1000, 2000, 3000, 65535, 65535, 32768, 12345, 40000];
    const bytes = await png16(samples, 2, 1);
    expect(pngBitDepth(bytes)).toBe(16);
    expect(isDepth16Image(bytes)).toBe(true);
    const doc = await importImage('deep.png', bytes);
    expect(doc.bitDepth).toBe(16);
    expect(doc.layers[0]?.floatMasterBitDepth).toBe(16);
    const master = masterPixels(doc.layers[0]!);
    expect(master?.rgba[0]).toBeCloseTo(srgbToLinear(1000 / 65535), 7);
    expect(master?.rgba[2]).toBeCloseTo(srgbToLinear(3000 / 65535), 7);

    const png = await exportImage(doc, 'png');
    expect(pngBitDepth(png)).toBe(16);
    expect(await ushortSamples(png)).toEqual(samples);
    const tiff = await exportImage(doc, 'tiff');
    expect(isDepth16Image(tiff)).toBe(true);
    expect(await ushortSamples(tiff)).toEqual(samples);
    const scaled = await exportImage(doc, 'png', 90, 2);
    expect(pngBitDepth(scaled)).toBe(16);
    expect((await sharp(scaled).metadata()).width).toBe(4);
  });

  test('placed 16-bit PNG lands as a 16-bit master, document depth follows', async () => {
    const bytes = await png16([1000, 2000, 3000, 65535], 1, 1);
    const doc = await createDocument('placed', 1, 1, { background: 'transparent' });
    const layer = await placeIntoDocument(doc, { name: 'deep.png', buffer: bytes });
    expect(doc.bitDepth).toBe(16);
    expect(layer.floatMasterBitDepth).toBe(16);
    expect(masterPixels(layer)?.rgba[0]).toBeCloseTo(srgbToLinear(1000 / 65535), 7);
  });

  test('8-bit images carry no master', async () => {
    const png = await sharp({
      create: { width: 1, height: 1, channels: 4, background: { r: 9, g: 8, b: 7, alpha: 1 } },
    })
      .png()
      .toBuffer();
    expect(isDepth16Image(png)).toBe(false);
    expect(await depth16MasterTiff(png)).toBeNull();
    const doc = await importImage('plain.png', png);
    expect(doc.bitDepth).toBeUndefined();
    expect(doc.layers[0]?.floatTiffBase64).toBeUndefined();
  });
});

describe('float pixel tools (PLAN 27)', () => {
  test('brush paints the master, untouched HDR pixels stay exact', async () => {
    const doc = await hdrDoc();
    const painted = await applyBrushStroke(doc.layers[0]!, doc, {
      points: [{ x: 2, y: 0 }],
      size: 1,
      hardness: 1,
      color: { r: 255, g: 0, b: 0 },
      opacity: 1,
    });
    const rgba = masterPixels(painted)?.rgba;
    expect(rgba?.[0]).toBe(4);
    expect(rgba?.[1]).toBe(0.5);
    expect(rgba?.[2]).toBe(-0.25);
    expect(rgba?.[4]).toBe(0);
    expect(rgba?.[5]).toBe(2);
    expect(rgba?.[8]).toBeCloseTo(1, 6);
    expect(rgba?.[9]).toBeCloseTo(0, 6);
    // Preview regenerated from the master: HDR clamps, paint shows.
    const { data } = await sharp(Buffer.from(painted.pngBase64, 'base64'))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect(data[0]).toBe(255);
    expect(data[8]).toBe(255);
    expect(data[9]).toBe(0);
  });

  test('fill and adjust run unclamped on the master', async () => {
    const doc = await hdrDoc();
    const filled = await fillLayer(doc.layers[0]!, doc, { r: 0, g: 0, b: 0 }, 0.5);
    // Encoded-space half mix of HDR 4.0 stays far above the clamped
    // preview mix (which would land near linear 0.21).
    expect(masterPixels(filled)?.rgba[0]).toBeGreaterThan(0.75);
    const inverted = await adjustLayer(doc.layers[0]!, doc, { invert: true });
    expect(masterPixels(inverted)?.rgba[0]).toBeLessThan(0);
    expect(masterPixels(inverted)?.rgba[8]).toBeCloseTo(0, 6);
  });

  test('geometry resamples the master: crop/flip exact, resize averages linear', async () => {
    const doc = await hdrDoc();
    const cropped = await cropDocument(doc, 1, 0, 2, 1);
    expect(masterPixels(cropped.layers[0]!)?.rgba[1]).toBe(2);
    const flipped = await rotateDocument(doc, 'flipH');
    expect(masterPixels(flipped.layers[0]!)?.rgba[8]).toBe(4);
    const resized = await resizeImage(doc, 2, 1);
    const rgba = masterPixels(resized.layers[0]!)?.rgba;
    // Bilinear in linear float: 0.75 * 4 + 0.25 * 0.
    expect(rgba?.[0]).toBeCloseTo(3, 6);
    const transformed = await transformLayer(doc.layers[0]!, doc, { flipH: true });
    expect(masterPixels(transformed)?.rgba[8]).toBe(4);
    expect(masterPixels(transformed)?.rgba[0]).toBeCloseTo(1, 6);
  });

  test('applying a mask scales master alpha and keeps HDR colour', async () => {
    const doc = await hdrDoc();
    const mask = await sharp(
      Buffer.from([128, 128, 128, 255, 255, 255, 255, 255, 255, 255, 255, 255]),
      {
        raw: { width: 3, height: 1, channels: 4 },
      },
    )
      .png()
      .toBuffer();
    const applied = await applyLayerMask({
      ...doc.layers[0]!,
      maskPngBase64: mask.toString('base64'),
    });
    const rgba = masterPixels(applied)?.rgba;
    expect(rgba?.[0]).toBe(4);
    expect(rgba?.[3]).toBeCloseTo(128 / 255, 6);
    expect(rgba?.[7]).toBeCloseTo(1, 6);
  });

  test('merging float layers composites in linear float', async () => {
    const doc = await hdrDoc();
    const merged = await mergeLayers(doc, doc.layers, 'Merged');
    expect(merged.floatMasterBitDepth).toBe(32);
    expect(masterPixels(merged)?.rgba[0]).toBeCloseTo(4, 6);
    expect(masterPixels(merged)?.rgba[5]).toBeCloseTo(2, 6);
  });

  test('destructive filter and retouch run on the master, untouched exact', async () => {
    const doc = await hdrDoc();
    const mask = new Float32Array([0, 1, 0]);
    const filtered = await applyFilterToLayer(doc.layers[0]!, 'gaussian-blur', { radius: 2 }, mask);
    const filteredRgba = masterPixels(filtered)?.rgba;
    expect(filteredRgba?.[0]).toBe(4);
    expect(filteredRgba?.[8]).toBe(1);
    expect(filteredRgba?.[5]).not.toBe(2);

    const dodged = await applyRetouchStroke(
      doc.layers[0]!,
      {
        tool: 'dodge',
        points: [{ x: 2, y: 0 }],
        size: 1,
        hardness: 1,
        strength: 0.5,
      },
      null,
    );
    const dodgedRgba = masterPixels(dodged)?.rgba;
    expect(dodgedRgba?.[0]).toBe(4);
    expect(dodgedRgba?.[5]).toBe(2);
  });

  test('filters compute on exact float highlights, not the clamped preview', async () => {
    const doc = await hdrDoc();
    const encodedHdr = linearToSrgbEncoded(4) * 255;
    // Box blur spreads the HDR highlight by its encoded value: the
    // centre pixel gains a third of it, far above what a clamped
    // 255 preview could carry into it.
    const blurred = await applyFilterToLayer(doc.layers[0]!, 'box-blur', { radius: 1 });
    const blurredRgba = masterPixels(blurred)?.rgba;
    expect(blurredRgba?.[0]).toBeCloseTo(srgbToLinear((encodedHdr * 2) / 3 / 255), 5);
    expect(blurredRgba?.[4]).toBeCloseTo(srgbToLinear((encodedHdr + 255) / 3 / 255), 5);
    expect(blurredRgba?.[4]).toBeGreaterThan(0.8);
    // Unsharp overshoot pushes the highlight past its master value
    // instead of clamping at the preview's 255.
    const sharpened = await applyFilterToLayer(doc.layers[0]!, 'unsharp-mask', {
      radius: 1,
      amount: 1,
    });
    expect(masterPixels(sharpened)?.rgba[0]).toBeGreaterThan(4);
    // Gallery kernels take the same float path (diamond average).
    const gallery = await applyFilterToLayer(doc.layers[0]!, 'shape-blur', {
      radius: 1,
      amount: 1,
    });
    expect(masterPixels(gallery)?.rgba[0]).toBeCloseTo(srgbToLinear((encodedHdr * 4) / 5 / 255), 5);
    // Halftone dot maths stays finite above white.
    for (const filter of ['colour-halftone', 'halftone-pattern'] as const) {
      const dotted = await applyFilterToLayer(doc.layers[0]!, filter, {});
      expect([...(masterPixels(dotted)?.rgba ?? [])].every(Number.isFinite)).toBe(true);
    }
  });

  test('smart filters render exact-float through the compositor', async () => {
    const doc = await hdrDoc();
    const encodedHdr = linearToSrgbEncoded(4) * 255;
    const [hdrLayer, topLayer] = doc.layers;
    if (!hdrLayer || !topLayer) throw new Error('hdr document layers missing');
    hdrLayer.smartFilters = [
      { id: 'blur', filter: 'box-blur', params: { radius: 1 }, enabled: true, opacity: 1 },
    ];
    // Float export filters the master: the centre pixel gains a third
    // of the HDR highlight's encoded value, not the clamped preview's.
    const exported = floatTiffPixels(await exportImage(doc, 'tiff'))?.rgba;
    expect(exported?.[0]).toBeCloseTo(srgbToLinear((encodedHdr * 2) / 3 / 255), 5);
    expect(exported?.[4]).toBeCloseTo(srgbToLinear((encodedHdr + 255) / 3 / 255), 5);
    expect(exported?.[4]).toBeGreaterThan(0.8);
    // Merge bakes the same exact-float stack into the merged master.
    const merged = await mergeLayers(doc, doc.layers, 'Merged');
    expect(masterPixels(merged)?.rgba[4]).toBeCloseTo(exported?.[4] ?? 0, 6);
    expect(merged.smartFilters).toBeUndefined();
    // The preview composite clamps the float-filtered master: centre
    // red reads the spread highlight (240), not a preview blur (170).
    const preview = await sharp(await exportPng(doc))
      .ensureAlpha()
      .raw()
      .toBuffer();
    expect(preview[4]).toBe(240);
    // Per-filter opacity blends in encoded float space.
    const [blurFilter] = hdrLayer.smartFilters ?? [];
    if (!blurFilter) throw new Error('smart filter missing');
    blurFilter.opacity = 0.5;
    const half = floatTiffPixels(await exportImage(doc, 'tiff'))?.rgba;
    expect(half?.[4]).toBeCloseTo(srgbToLinear((((encodedHdr + 255) / 3) * 0.5) / 255), 5);
    // Stack order: solarize after the blur inverts the unclamped
    // blurred highlight below zero instead of clamping at white.
    hdrLayer.smartFilters = [
      { id: 'blur', filter: 'box-blur', params: { radius: 1 }, enabled: true, opacity: 1 },
      { id: 'solar', filter: 'solarize', params: {}, enabled: true, opacity: 1 },
    ];
    const stacked = floatTiffPixels(await exportImage(doc, 'tiff'))?.rgba;
    expect(stacked?.[0]).toBeCloseTo(srgbToLinear((255 - (encodedHdr * 2) / 3) / 255), 5);
    expect(stacked?.[0]).toBeLessThan(0);
    // Disabled entries leave the master exact.
    for (const filter of hdrLayer.smartFilters ?? []) filter.enabled = false;
    const disabled = floatTiffPixels(await exportImage(doc, 'tiff'))?.rgba;
    expect(disabled?.[0]).toBe(4);
    expect(disabled?.[4]).toBe(0);
    // An 8-bit layer's stack still renders in the float composite.
    const red = await sharp({
      create: { width: 3, height: 1, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 1 } },
    })
      .png()
      .toBuffer();
    doc.layers[1] = {
      ...topLayer,
      pngBase64: red.toString('base64'),
      smartFilters: [{ id: 'solar', filter: 'solarize', params: {}, enabled: true, opacity: 1 }],
    };
    const eightBit = floatTiffPixels(await exportImage(doc, 'tiff'))?.rgba;
    expect(eightBit?.[0]).toBeCloseTo(0, 6);
    expect(eightBit?.[3]).toBeCloseTo(1, 6);
    // A fill layer's stack renders its generated pixels, alpha intact.
    doc.layers = [
      {
        id: 'fill',
        name: 'Fill',
        visible: true,
        opacity: 1,
        blendMode: 'normal',
        kind: 'fill',
        fill: { type: 'solid', color: { r: 255, g: 0, b: 0 } },
        pngBase64: red.toString('base64'),
        smartFilters: [{ id: 'solar', filter: 'solarize', params: {}, enabled: true, opacity: 1 }],
      },
    ];
    const filled = floatTiffPixels(await exportImage(doc, 'tiff'))?.rgba;
    expect(filled?.[0]).toBeCloseTo(0, 6);
    expect(filled?.[3]).toBeCloseTo(1, 6);
  });

  test('clone, patch and content-aware fill copy exact HDR values', async () => {
    const doc = await hdrDoc();
    const cloned = await applyRetouchStroke(
      doc.layers[0]!,
      {
        tool: 'clone',
        points: [{ x: 2, y: 0 }],
        size: 1,
        hardness: 1,
        strength: 1,
        source: { x: 0, y: 0 },
      },
      null,
    );
    const clonedRgba = masterPixels(cloned)?.rgba;
    expect(clonedRgba?.[8]).toBeCloseTo(4, 6);
    expect(clonedRgba?.[9]).toBeCloseTo(0.5, 6);
    expect(clonedRgba?.[10]).toBeCloseTo(-0.25, 6);

    const patched = await patchLayer(
      doc.layers[0]!,
      new Float32Array([0, 0, 1]),
      { x: -2, y: 0 },
      true,
    );
    expect(masterPixels(patched)?.rgba[8]).toBeCloseTo(4, 6);
    expect(masterPixels(patched)?.rgba[10]).toBeCloseTo(-0.25, 6);

    const filled = await contentAwareFillLayer(doc.layers[0]!, new Float32Array([0, 1, 0]));
    // Diffusion between the HDR pixel and white stays above white in
    // red; the clamped preview could only diffuse toward 255.
    expect(masterPixels(filled)?.rgba[4]).toBeGreaterThan(1);
    expect(masterPixels(filled)?.rgba[0]).toBe(4);
  });

  test('bit-depth conversion clamps, drops and gains masters', async () => {
    const doc = await hdrDoc();
    const depth16 = await convertLayerBitDepth(doc.layers[0]!, 16, doc.width, doc.height);
    expect(depth16.floatMasterBitDepth).toBe(16);
    expect(masterPixels(depth16)?.rgba[0]).toBe(1);
    expect(masterPixels(depth16)?.rgba[2]).toBe(0);
    const depth8 = await convertLayerBitDepth(depth16, 8, doc.width, doc.height);
    expect(depth8.floatTiffBase64).toBeUndefined();
    const regained = await convertLayerBitDepth(depth8, 16, doc.width, doc.height);
    expect(regained.floatMasterBitDepth).toBe(16);
    expect(masterPixels(regained)?.rgba[0]).toBeCloseTo(1, 6);
  });

  test('float TIFF export after a brush edit carries the edit', async () => {
    const doc = await hdrDoc();
    doc.layers[0] = await applyBrushStroke(doc.layers[0]!, doc, {
      points: [{ x: 0, y: 0 }],
      size: 1,
      hardness: 1,
      color: { r: 0, g: 0, b: 255 },
      opacity: 1,
    });
    const exported = floatTiffPixels(await exportImage(doc, 'tiff'));
    expect(exported?.rgba[0]).toBeCloseTo(0, 6);
    expect(exported?.rgba[2]).toBeCloseTo(1, 6);
    expect(exported?.rgba[5]).toBeCloseTo(2, 6);
  });
});
