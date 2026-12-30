import { describe, expect, test } from 'bun:test';
import { createDocument, importImage } from '../../../packages/server/src/image-core';
import { decodeExrToFloatTiff, decoderFidelity } from '../../../packages/server/src/image-decoders';
import {
  compositeFloatRgba,
  convertLayerBitDepth,
  depth16MasterTiff,
  documentBitDepth,
  floatMasterFromTiff,
  isDepth16Image,
  masterPixels,
  raiseDocumentBitDepth,
} from '../../../packages/server/src/image-depth';
import { decodeExr, encodeExr, encodeExrRgba } from '../../../packages/server/src/image-exr';
import { importDocumentFormat } from '../../../packages/server/src/image-formats';
import {
  floatHeadroom,
  floatTiff,
  floatTiffInfo,
  floatTiffPixels,
  srgbToLinear,
} from '../../../packages/server/src/image-hdr';
import { placeIntoDocument } from '../../../packages/server/src/image-import';

/**
 * Rows 44+45: EXR float headroom + document model bit depth, whole.
 * Row 15 already landed the float-TIFF intermediate, gain-map
 * composition and non-finite refusal; these cover what remained:
 * display window, consistent channel layers, float/half TIFF at
 * depth through every entry point, and depth-model invariants.
 */

/** Minimal TIFF writer for shapes the canonical writer never emits. */
function tiffVariant(options: {
  width: number;
  height: number;
  bits: 16 | 32;
  sampleFormat: 1 | 3;
  spp: number;
  planar?: 1 | 2;
  bigEndian?: boolean;
  bigTiff?: boolean;
  compression?: number;
  /** Raw sample values in file order (strips as laid out). */
  samples: number[];
  rowsPerStrip?: number;
}): Buffer {
  const be = options.bigEndian ?? false;
  const big = options.bigTiff ?? false;
  const planar = options.planar ?? 1;
  const rowsPerStrip = options.rowsPerStrip ?? options.height;
  const stripsPerPlane = Math.ceil(options.height / rowsPerStrip);
  const stripCount = planar === 2 ? stripsPerPlane * options.spp : stripsPerPlane;
  const sampleBytes = options.bits / 8;
  const samplesPerStrip = (options.samples.length / stripCount) | 0;
  const data = Buffer.alloc(options.samples.length * sampleBytes);
  options.samples.forEach((value, i) => {
    const at = i * sampleBytes;
    if (options.bits === 32 && options.sampleFormat === 3)
      be ? data.writeFloatBE(value, at) : data.writeFloatLE(value, at);
    else if (options.bits === 32)
      be ? data.writeUInt32BE(value, at) : data.writeUInt32LE(value, at);
    else be ? data.writeUInt16BE(value, at) : data.writeUInt16LE(value, at);
  });
  const headerBytes = big ? 16 : 8;
  const stripOffsets = Array.from(
    { length: stripCount },
    (_, i) => headerBytes + i * samplesPerStrip * sampleBytes,
  );
  const ifdOffset = headerBytes + data.length;
  const entrySize = big ? 20 : 12;
  const entries: Array<[number, number, number[]]> = [
    [256, 4, [options.width]],
    [257, 4, [options.height]],
    [258, 3, Array.from({ length: options.spp }, () => options.bits)],
    [259, 3, [options.compression ?? 1]],
    [262, 3, [options.spp >= 3 ? 2 : 1]],
    [273, big ? 16 : 4, stripOffsets],
    [277, 3, [options.spp]],
    [278, 4, [rowsPerStrip]],
    [279, big ? 16 : 4, Array.from({ length: stripCount }, () => samplesPerStrip * sampleBytes)],
    [284, 3, [planar]],
    ...(options.spp === 4 || options.spp === 2
      ? [[338, 3, [2]] as [number, number, number[]]]
      : []),
    [339, 3, Array.from({ length: options.spp }, () => options.sampleFormat)],
  ];
  const inline = big ? 8 : 4;
  const typeBytes = (type: number) => (type === 3 ? 2 : type === 4 ? 4 : 8);
  let extraAt = ifdOffset + (big ? 8 : 2) + entries.length * entrySize + (big ? 8 : 4);
  const extras: Buffer[] = [];
  const ifd = Buffer.alloc((big ? 8 : 2) + entries.length * entrySize + (big ? 8 : 4));
  const w16 = (buf: Buffer, v: number, at: number) =>
    be ? buf.writeUInt16BE(v, at) : buf.writeUInt16LE(v, at);
  const w32 = (buf: Buffer, v: number, at: number) =>
    be ? buf.writeUInt32BE(v, at) : buf.writeUInt32LE(v, at);
  const w64 = (buf: Buffer, v: number, at: number) =>
    be ? buf.writeBigUInt64BE(BigInt(v), at) : buf.writeBigUInt64LE(BigInt(v), at);
  if (big) w64(ifd, entries.length, 0);
  else w16(ifd, entries.length, 0);
  entries.forEach(([tag, type, values], i) => {
    const at = (big ? 8 : 2) + i * entrySize;
    w16(ifd, tag, at);
    w16(ifd, type, at + 2);
    if (big) w64(ifd, values.length, at + 4);
    else w32(ifd, values.length, at + 4);
    const valueAt = at + (big ? 12 : 8);
    const total = typeBytes(type) * values.length;
    const target = total <= inline ? ifd : Buffer.alloc(total);
    const base = total <= inline ? valueAt : 0;
    values.forEach((value, j) => {
      const pos = base + j * typeBytes(type);
      if (type === 3) w16(target, value, pos);
      else if (type === 4) w32(target, value, pos);
      else w64(target, value, pos);
    });
    if (total > inline) {
      if (big) w64(ifd, extraAt, valueAt);
      else w32(ifd, extraAt, valueAt);
      extras.push(target);
      extraAt += total;
    }
  });
  const head = Buffer.alloc(headerBytes);
  head.write(be ? 'MM' : 'II', 0, 'ascii');
  w16(head, big ? 43 : 42, 2);
  if (big) {
    w16(head, 8, 4);
    w64(head, ifdOffset, 8);
  } else w32(head, ifdOffset, 4);
  return Buffer.concat([head, data, ifd, ...extras]);
}

const half = (value: number): number => {
  // Only exact values are used below.
  const table: Record<string, number> = {
    '0': 0x0000,
    '0.5': 0x3800,
    '1': 0x3c00,
    '2': 0x4000,
    '4': 0x4400,
    '-0.25': 0xb400,
  };
  const bits = table[String(value)];
  if (bits === undefined) throw new Error(`no half fixture for ${value}`);
  return bits;
};

describe('row 44: EXR float headroom', () => {
  test('display window is the canvas; data window pads and crops onto it', async () => {
    const rgba = new Float32Array([4, 0, 0, 1, 0, 2, 0, 1, 0, 0, 0.5, 1, 1, 1, 1, 1]);
    const bytes = encodeExrRgba(2, 2, rgba, { pixelType: 'float', compression: 'none' });
    const patchDisplay = (box: [number, number, number, number]) => {
      const out = Buffer.from(bytes);
      const at = out.indexOf('displayWindow\0box2i\0');
      expect(at).toBeGreaterThan(0);
      const valueAt = at + 'displayWindow\0box2i\0'.length + 4;
      box.forEach((v, i) => {
        out.writeInt32LE(v, valueAt + i * 4);
      });
      return out;
    };
    const padded = decodeExr(patchDisplay([-1, -1, 2, 2]));
    expect([padded.width, padded.height]).toEqual([4, 4]);
    expect(padded.dataWindow).toEqual({ xmin: 0, ymin: 0, xmax: 1, ymax: 1 });
    // Data lands at (1,1); the pad ring is transparent black.
    expect([...padded.rgba.subarray(0, 4)]).toEqual([0, 0, 0, 0]);
    const centre = (1 * 4 + 1) * 4;
    expect(padded.rgba[centre]).toBeCloseTo(4, 5);
    const cropped = decodeExr(patchDisplay([0, 0, 0, 0]));
    expect([cropped.width, cropped.height]).toEqual([1, 1]);
    expect(cropped.rgba[0]).toBeCloseTo(4, 5);
    // And through the decoder master at document depth 32.
    const master = floatTiffPixels(await decodeExrToFloatTiff(patchDisplay([-1, -1, 2, 2])));
    expect([master?.width, master?.height]).toEqual([4, 4]);
    expect(floatHeadroom(master?.rgba ?? new Float32Array()).aboveWhite).toBeGreaterThan(0);
  });

  test('one channel layer reads consistently, never mixed passes', () => {
    const plane = (v: number) => new Float32Array([v]);
    const bytes = encodeExr(
      1,
      1,
      [
        { name: 'diffuse.R', pixelType: 'float', data: plane(4) },
        { name: 'diffuse.G', pixelType: 'float', data: plane(0.5) },
        { name: 'diffuse.B', pixelType: 'float', data: plane(0.25) },
        { name: 'diffuse.A', pixelType: 'float', data: plane(1) },
        { name: 'specular.R', pixelType: 'float', data: plane(99) },
        { name: 'specular.G', pixelType: 'float', data: plane(99) },
        { name: 'specular.B', pixelType: 'float', data: plane(99) },
      ],
      { compression: 'none' },
    );
    const image = decodeExr(bytes);
    expect([...image.rgba]).toEqual([4, 0.5, 0.25, 1]);
  });

  test('alpha outside 0..1 unpremultiplies; alpha 0 keeps stored RGB', () => {
    const plane = (v: number) => new Float32Array([v]);
    const bytes = encodeExr(
      2,
      1,
      [
        { name: 'R', pixelType: 'float', data: new Float32Array([8, 3]) },
        { name: 'G', pixelType: 'float', data: new Float32Array([2, 1]) },
        { name: 'B', pixelType: 'float', data: new Float32Array([1, 0.5]) },
        { name: 'A', pixelType: 'float', data: new Float32Array([2, 0]) },
      ],
      { compression: 'none' },
    );
    void plane;
    const image = decodeExr(bytes);
    expect([...image.rgba]).toEqual([4, 1, 0.5, 2, 3, 1, 0.5, 0]);
  });

  test('fidelity contract names display window, layers and 8-bit clamp', () => {
    const losses = decoderFidelity('exr')?.losses.join(' ') ?? '';
    expect(losses).toContain('display window is the document canvas');
    expect(losses).toContain('one channel layer');
    expect(losses).toContain('8-bit export formats clamp headroom');
    expect(losses).toContain('document depth follows the deepest master');
  });
});

describe('row 45: document model bit depth', () => {
  test('float TIFF shapes read exactly: BE RGB, planar RGBA, half, gray', () => {
    const beRgb = tiffVariant({
      width: 2,
      height: 1,
      bits: 32,
      sampleFormat: 3,
      spp: 3,
      bigEndian: true,
      samples: [4, 0.5, -0.25, 0, 2, 1],
    });
    expect([...(floatTiffPixels(beRgb)?.rgba ?? [])]).toEqual([4, 0.5, -0.25, 1, 0, 2, 1, 1]);

    const planar = tiffVariant({
      width: 2,
      height: 1,
      bits: 32,
      sampleFormat: 3,
      spp: 4,
      planar: 2,
      samples: [4, 0, 0.5, 2, 0.25, 1, 1, 0.5],
    });
    expect([...(floatTiffPixels(planar)?.rgba ?? [])]).toEqual([4, 0.5, 0.25, 1, 0, 2, 1, 0.5]);

    const halfTiff = tiffVariant({
      width: 1,
      height: 1,
      bits: 16,
      sampleFormat: 3,
      spp: 4,
      samples: [half(4), half(0.5), half(-0.25), half(1)],
    });
    expect(isDepth16Image(halfTiff)).toBe(false);
    const master = floatMasterFromTiff(halfTiff);
    expect(master?.bitDepth).toBe(32);
    expect([...(floatTiffPixels(master?.master ?? Buffer.alloc(0))?.rgba ?? [])]).toEqual([
      4, 0.5, -0.25, 1,
    ]);

    const gray = tiffVariant({
      width: 1,
      height: 1,
      bits: 32,
      sampleFormat: 3,
      spp: 1,
      samples: [2.5],
    });
    expect([...(floatTiffPixels(gray)?.rgba ?? [])]).toEqual([2.5, 2.5, 2.5, 1]);
  });

  test('compressed float TIFF and non-finite samples refuse by name', () => {
    const compressed = tiffVariant({
      width: 1,
      height: 1,
      bits: 32,
      sampleFormat: 3,
      spp: 4,
      compression: 5,
      samples: [4, 0, 0, 1],
    });
    expect(floatTiffPixels(compressed)).toBeNull();
    expect(() => floatMasterFromTiff(compressed)).toThrow(/not readable exactly/);
    const nan = floatTiff(1, 1, new Float32Array([0.5, 0.5, 0.5, 1]));
    nan.writeFloatLE(Number.NaN, 8);
    expect(() => floatMasterFromTiff(nan)).toThrow(/non-finite/);
    expect(() => floatTiff(1, 1, new Float32Array([Number.POSITIVE_INFINITY, 0, 0, 1]))).toThrow(
      /non-finite/,
    );
  });

  test('BigTIFF 16-bit integer reports depth and lands a 16-bit master', async () => {
    const big = tiffVariant({
      width: 2,
      height: 1,
      bits: 16,
      sampleFormat: 1,
      spp: 4,
      bigTiff: true,
      samples: [65535, 32768, 0, 65535, 0, 16384, 65535, 65535],
    });
    expect(floatTiffInfo(big)?.bigTiff).toBe(true);
    expect(isDepth16Image(big)).toBe(true);
    const master = await depth16MasterTiff(big);
    expect(master).not.toBeNull();
    const pixels = floatTiffPixels(master ?? Buffer.alloc(0));
    expect(pixels?.rgba[0]).toBeCloseTo(1, 5);
    expect(pixels?.rgba[3]).toBeCloseTo(1, 5);
  });

  test('every entry point opens/places float TIFF at depth 32', async () => {
    const halfTiff = tiffVariant({
      width: 1,
      height: 1,
      bits: 16,
      sampleFormat: 3,
      spp: 4,
      samples: [half(4), half(0.5), half(0), half(1)],
    });
    const opened = await importImage('half.tiff', halfTiff);
    expect(opened.bitDepth).toBe(32);
    expect(masterPixels(opened.layers[0] as never)?.rgba[0]).toBeCloseTo(4, 5);

    const formatted = await importDocumentFormat('half.tiff', halfTiff);
    expect(formatted.doc.bitDepth).toBe(32);
    expect(masterPixels(formatted.doc.layers[0] as never)?.rgba[0]).toBeCloseTo(4, 5);

    const doc = await createDocument('place-target', 4, 4, { background: 'transparent' });
    expect(doc.bitDepth ?? 8).toBe(8);
    const layer = await placeIntoDocument(doc, { name: 'half.tiff', buffer: halfTiff });
    expect(layer.floatMasterBitDepth).toBe(32);
    expect(doc.bitDepth).toBe(32);
    expect(documentBitDepth(doc.layers)).toBe(32);
  });

  test('16-bit PNG opens at depth through the formats path too', async () => {
    const { encodeDepth16 } = await import('../../../packages/server/src/image-depth');
    const rgba = new Float32Array([srgbToLinear(0.5), 0, 0, 1]);
    const png = await encodeDepth16(rgba, 1, 1, 'png');
    const formatted = await importDocumentFormat('deep.png', png);
    expect(formatted.doc.bitDepth).toBe(16);
    expect(formatted.doc.layers[0]?.floatMasterBitDepth).toBe(16);
  });

  test('depth invariants: raise-only document depth, mismatch refusal, 16-bit alpha clamp', async () => {
    const doc = {
      bitDepth: 32 as const,
      layers: [{ pngBase64: '' }],
    };
    raiseDocumentBitDepth(doc);
    expect(doc.bitDepth).toBe(32);

    const master = floatTiff(2, 1, new Float32Array([4, 0, 0, 2, 0, 0, 0, 1]));
    const layer = {
      pngBase64: '',
      floatTiffBase64: master.toString('base64'),
      floatMasterBitDepth: 32 as const,
      visible: true,
      opacity: 1,
    };
    await expect(compositeFloatRgba([layer], 4, 4)).rejects.toThrow(/refusing to composite/);
    const converted = await convertLayerBitDepth(layer, 16, 2, 1);
    const pixels = masterPixels(converted);
    expect(pixels?.rgba[0]).toBeCloseTo(1, 5);
    expect(pixels?.rgba[3]).toBeCloseTo(1, 5);
  });
});
