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

describe('float compositor stack semantics (PLAN 27)', () => {
  async function solidPng(r: number, g: number, b: number, a = 255): Promise<string> {
    const data = Buffer.from([r, g, b, a, r, g, b, a, r, g, b, a]);
    return (
      await sharp(data, { raw: { width: 3, height: 1, channels: 4 } })
        .png()
        .toBuffer()
    ).toString('base64');
  }
  async function maskPng(values: number[]): Promise<string> {
    const data = Buffer.alloc(values.length * 4);
    values.forEach((v, p) => {
      data[p * 4] = data[p * 4 + 1] = data[p * 4 + 2] = v;
      data[p * 4 + 3] = 255;
    });
    return (
      await sharp(data, { raw: { width: values.length, height: 1, channels: 4 } })
        .png()
        .toBuffer()
    ).toString('base64');
  }
  const exportedRgba = async (doc: Awaited<ReturnType<typeof hdrDoc>>) =>
    floatTiffPixels(await exportImage(doc, 'tiff'))?.rgba;

  test('blend modes run encoded-float unclamped over HDR', async () => {
    const doc = await hdrDoc();
    const encodedHdr = linearToSrgbEncoded(4) * 255;
    doc.layers[1] = {
      ...doc.layers[1]!,
      pngBase64: await solidPng(128, 128, 128),
      blendMode: 'multiply',
    };
    const multiplied = await exportedRgba(doc);
    // Multiply scales the highlight by the source's encoded value,
    // far above multiplying the clamped preview (which caps at 128).
    expect(multiplied?.[0]).toBeCloseTo(srgbToLinear((encodedHdr * 128) / 255 / 255), 5);
    expect(multiplied?.[0]).toBeGreaterThan(0.75);
    // Linear dodge adds past white instead of clamping to it.
    doc.layers[1] = {
      ...doc.layers[1]!,
      pngBase64: await solidPng(255, 255, 255),
      blendMode: 'linear-dodge',
    };
    const dodged = await exportedRgba(doc);
    expect(dodged?.[8]).toBeCloseTo(srgbToLinear(2), 5);
    expect(dodged?.[8]).toBeGreaterThan(4);
    // Subtract goes below black; screen by black is the identity.
    doc.layers[1] = { ...doc.layers[1]!, blendMode: 'subtract' };
    expect((await exportedRgba(doc))?.[8]).toBeCloseTo(0, 6);
    doc.layers[1] = { ...doc.layers[1]!, pngBase64: await solidPng(0, 0, 0), blendMode: 'screen' };
    expect((await exportedRgba(doc))?.[0]).toBeCloseTo(4, 6);
    // Every blend mode stays finite over HDR, HSL modes included.
    for (const blendMode of [
      'dissolve',
      'darken',
      'color-burn',
      'linear-burn',
      'darker-color',
      'lighten',
      'color-dodge',
      'lighter-color',
      'overlay',
      'soft-light',
      'hard-light',
      'vivid-light',
      'linear-light',
      'pin-light',
      'hard-mix',
      'difference',
      'exclusion',
      'divide',
      'hue',
      'saturation',
      'color',
      'luminosity',
      'behind',
      'clear',
    ] as const) {
      doc.layers[1] = { ...doc.layers[1]!, pngBase64: await solidPng(200, 40, 90), blendMode };
      const rgba = await exportedRgba(doc);
      expect([...(rgba ?? [])].every(Number.isFinite)).toBe(true);
    }
  });

  test('mask, fill opacity and styles composite in float', async () => {
    const doc = await hdrDoc();
    doc.layers[1] = {
      ...doc.layers[1]!,
      pngBase64: await solidPng(255, 0, 0),
      maskPngBase64: await maskPng([0, 128, 255]),
      maskEnabled: true,
    };
    const masked = await exportedRgba(doc);
    expect(masked?.[0]).toBeCloseTo(4, 6);
    expect(masked?.[4]).toBeCloseTo(128 / 255, 5);
    expect(masked?.[5]).toBeCloseTo(2 * (127 / 255), 5);
    expect(masked?.[8]).toBeCloseTo(1, 6);
    expect(masked?.[9]).toBeCloseTo(0, 6);
    // A disabled mask reveals the whole layer again.
    doc.layers[1] = { ...doc.layers[1]!, maskEnabled: false };
    expect((await exportedRgba(doc))?.[0]).toBeCloseTo(1, 6);

    // Fill opacity 0 drops the HDR pixels, the colour overlay stays.
    const styled = await hdrDoc();
    styled.layers = [
      {
        ...styled.layers[0]!,
        fillOpacity: 0,
        styles: {
          colorOverlay: { enabled: true, color: { r: 0, g: 0, b: 255 }, opacity: 1 },
        },
      },
    ];
    const overlaid = await exportedRgba(styled);
    expect(overlaid?.[0]).toBeCloseTo(0, 6);
    expect(overlaid?.[2]).toBeCloseTo(1, 6);
    expect(overlaid?.[3]).toBeCloseTo(1, 6);

    // Drop shadow renders from the masked alpha beside the HDR pixel.
    const shadowDoc = await importImage(
      'shadow.tiff',
      floatTiff(3, 1, new Float32Array([4, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0])),
    );
    shadowDoc.layers = [
      {
        ...shadowDoc.layers[0]!,
        styles: {
          dropShadow: {
            enabled: true,
            color: { r: 0, g: 0, b: 0 },
            opacity: 1,
            angle: 90,
            distance: 1,
            size: 0,
          },
        },
      },
    ];
    const shadowed = await exportedRgba(shadowDoc);
    expect(shadowed?.[0]).toBeCloseTo(4, 6);
    expect(shadowed?.[7]).toBeCloseTo(1, 6);
    expect(shadowed?.[11]).toBeCloseTo(0, 6);
  });

  test('clipping, fill and adjustment layers composite in float', async () => {
    const doc = await importImage(
      'clip.tiff',
      floatTiff(3, 1, new Float32Array([4, 0, 0, 1, 0, 2, 0, 0, 0, 0, 1, 1])),
    );
    doc.layers[1] = {
      ...doc.layers[1]!,
      pngBase64: await solidPng(0, 255, 0),
      clipped: true,
    };
    const clipped = await exportedRgba(doc);
    expect(clipped?.[1]).toBeCloseTo(1, 6);
    // The transparent base pixel clips the green layer away entirely.
    expect(clipped?.[7]).toBeCloseTo(0, 6);
    expect(clipped?.[9]).toBeCloseTo(1, 6);

    // A fill layer generates its pixels in the float composite and
    // blends with them (multiply by green keeps green, kills red).
    const filled = await hdrDoc();
    filled.layers[1] = {
      ...filled.layers[1]!,
      kind: 'fill',
      fill: { type: 'solid', color: { r: 0, g: 255, b: 0 } },
      blendMode: 'multiply',
    };
    const fillRgba = await exportedRgba(filled);
    expect(fillRgba?.[0]).toBeCloseTo(0, 6);
    expect(fillRgba?.[1]).toBeCloseTo(0.5, 5);
    expect(fillRgba?.[5]).toBeCloseTo(2, 5);

    // Adjustment layers transform the HDR composite unclamped:
    // exposure +1 doubles the encoded highlight past white, invert
    // takes it below black.
    const adjusted = await hdrDoc();
    const encodedHdr = linearToSrgbEncoded(4) * 255;
    adjusted.layers[1] = {
      ...adjusted.layers[1]!,
      kind: 'adjustment',
      adjustment: { type: 'exposure', params: { exposure: 1 } },
    };
    const exposed = await exportedRgba(adjusted);
    expect(exposed?.[0]).toBeCloseTo(srgbToLinear((encodedHdr * 2) / 255), 5);
    expect(exposed?.[0]).toBeGreaterThan(4);
    adjusted.layers[1] = {
      ...adjusted.layers[1]!,
      adjustment: { type: 'invert', params: {} },
    };
    expect((await exportedRgba(adjusted))?.[0]).toBeCloseTo(
      srgbToLinear((255 - encodedHdr) / 255),
      5,
    );
    expect((await exportedRgba(adjusted))?.[0]).toBeLessThan(0);
  });

  test('merge bakes the float stack; in-range export matches preview', async () => {
    const doc = await hdrDoc();
    doc.layers[1] = {
      ...doc.layers[1]!,
      pngBase64: await solidPng(128, 255, 128),
      blendMode: 'multiply',
      maskPngBase64: await maskPng([255, 128, 0]),
      maskEnabled: true,
    };
    const exported = await exportedRgba(doc);
    const merged = await mergeLayers(doc, doc.layers, 'Merged');
    const mergedRgba = masterPixels(merged)?.rgba;
    for (let at = 0; at < 12; at++) expect(mergedRgba?.[at]).toBeCloseTo(exported?.[at] ?? 0, 6);
    expect(mergedRgba?.[8]).toBeCloseTo(1, 6);

    // In-range stack: float export encoded back lands on the preview
    // composite (linear alpha mixing aside, within a few counts).
    const inRange = await importImage(
      'in-range.tiff',
      floatTiff(
        3,
        1,
        new Float32Array([
          srgbToLinear(180 / 255),
          srgbToLinear(170 / 255),
          srgbToLinear(160 / 255),
          1,
          srgbToLinear(180 / 255),
          srgbToLinear(170 / 255),
          srgbToLinear(160 / 255),
          1,
          srgbToLinear(180 / 255),
          srgbToLinear(170 / 255),
          srgbToLinear(160 / 255),
          1,
        ]),
      ),
    );
    inRange.layers[1] = {
      ...inRange.layers[1]!,
      pngBase64: await solidPng(120, 130, 140),
      blendMode: 'overlay',
      opacity: 0.7,
      maskPngBase64: await maskPng([200, 200, 200]),
      maskEnabled: true,
    };
    const floatRgba = await exportedRgba(inRange);
    const preview = await sharp(await exportPng(inRange))
      .ensureAlpha()
      .raw()
      .toBuffer();
    for (let channel = 0; channel < 3; channel++) {
      const encoded = linearToSrgbEncoded(floatRgba?.[channel] ?? 0) * 255;
      expect(Math.abs(encoded - (preview[channel] ?? 0))).toBeLessThanOrEqual(4);
    }
  });
});
