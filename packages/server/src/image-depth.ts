/**
 * Bit-depth document model (PLAN 27 tranche): 16-bit and 32-bit float
 * layers share one linear float master (`floatTiffBase64`, canvas-sized
 * 32-bit TIFF) beside the clamped 8-bit preview cache (`pngBase64`).
 * `floatMasterBitDepth` records which depth the master carries: 16 for
 * 16-bit decodes (JXL/RAW/16-bit PNG/TIFF, values in 0..1 at full
 * uint16 precision), 32 for HDR float (values outside 0..1). Absent
 * means 32, the depth float masters had before 16-bit landed.
 *
 * Pixel tools edit the master, never just the preview: they run in
 * sRGB-encoded float space on a 0..255 scale (the scale every tool's
 * maths is written in), unclamped and unrounded, so HDR headroom and
 * sub-8-bit 16-bit detail survive an edit and untouched pixels keep
 * their exact master values. The preview is regenerated from the
 * master on every commit, so the two never diverge. Destructive
 * filters and retouch run the same kernels on the encoded float
 * pixels, unclamped, so a blurred or cloned HDR highlight keeps its
 * exact value instead of the clamped preview's. Smart-filter stacks
 * render the same way at composite time: the float compositor
 * (image-core `compositeFloatLayers`, full stack semantics — blend
 * modes, masks, clipping, styles, fill opacity, adjustment/fill
 * layers) and the preview composite both filter the master, never
 * the preview cache.
 */
import { deflateSync } from 'node:zlib';
import sharp from 'sharp';
import {
  floatHeadroom,
  floatTiff,
  floatTiffInfo,
  floatTiffPixels,
  srgbToLinear,
} from './image-hdr';

export type MasterBitDepth = 16 | 32;

export interface FloatMasterLayer {
  pngBase64: string;
  floatTiffBase64?: string | undefined;
  floatMasterBitDepth?: MasterBitDepth | undefined;
}

export interface MasterPixels {
  width: number;
  height: number;
  /** Linear-light RGBA; RGB may lie outside 0..1 at 32-bit depth. */
  rgba: Float32Array;
}

/** sRGB encoding of linear light, sign-preserving outside 0..1. */
export function linearToSrgbEncoded(linear: number): number {
  if (linear < 0) return -linearToSrgbEncoded(-linear);
  return linear <= 0.0031308 ? linear * 12.92 : 1.055 * linear ** (1 / 2.4) - 0.055;
}

/** Parsed float master of a layer; null when the layer carries none. */
export function masterPixels(layer: FloatMasterLayer): MasterPixels | null {
  if (!layer.floatTiffBase64) return null;
  const pixels = floatTiffPixels(Buffer.from(layer.floatTiffBase64, 'base64'));
  if (!pixels)
    throw new Error(
      'Layer float master is not a readable 32-bit float TIFF — refusing to edit its preview cache alone.',
    );
  return pixels;
}

/** Clamped 8-bit preview RGBA for linear float pixels. */
export function previewRgba(rgba: Float32Array): Buffer {
  const out = Buffer.alloc(rgba.length);
  for (let at = 0; at < rgba.length; at += 4) {
    for (let channel = 0; channel < 3; channel++)
      out[at + channel] = Math.round(
        Math.min(1, Math.max(0, linearToSrgbEncoded(rgba[at + channel] ?? 0))) * 255,
      );
    out[at + 3] = Math.round(Math.min(1, Math.max(0, rgba[at + 3] ?? 0)) * 255);
  }
  return out;
}

export async function previewPngBase64(
  rgba: Float32Array,
  width: number,
  height: number,
): Promise<string> {
  return (
    await sharp(previewRgba(rgba), { raw: { width, height, channels: 4 } })
      .png()
      .toBuffer()
  ).toString('base64');
}

/** Layer fields committing linear float pixels as master + preview. */
export async function masterFields(
  rgba: Float32Array,
  width: number,
  height: number,
  bitDepth: MasterBitDepth,
): Promise<{
  pngBase64: string;
  floatTiffBase64: string;
  floatMasterBitDepth: MasterBitDepth;
}> {
  return {
    pngBase64: await previewPngBase64(rgba, width, height),
    floatTiffBase64: floatTiff(width, height, rgba).toString('base64'),
    floatMasterBitDepth: bitDepth,
  };
}

/** Linear master pixels in encoded tool space (0..255 scale, unclamped). */
export function encodedToolPixels(rgba: Float32Array): Float32Array {
  const out = new Float32Array(rgba.length);
  for (let at = 0; at < rgba.length; at += 4) {
    for (let channel = 0; channel < 3; channel++)
      out[at + channel] = linearToSrgbEncoded(rgba[at + channel] ?? 0) * 255;
    out[at + 3] = (rgba[at + 3] ?? 0) * 255;
  }
  return out;
}

/** Encoded tool pixels back to linear light; alpha clamps to coverage. */
export function linearFromToolPixels(data: Float32Array): Float32Array {
  const out = new Float32Array(data.length);
  for (let at = 0; at < data.length; at += 4) {
    for (let channel = 0; channel < 3; channel++)
      out[at + channel] = srgbToLinear((data[at + channel] ?? 0) / 255);
    out[at + 3] = Math.min(1, Math.max(0, (data[at + 3] ?? 0) / 255));
  }
  return out;
}

export type PixelData = Buffer | Float32Array;

/** Copy pixel data in its own storage kind (8-bit bytes or float). */
export function clonePixels(src: PixelData): PixelData {
  return src instanceof Float32Array ? new Float32Array(src) : Buffer.from(src);
}

/** Zeroed pixel data in the same storage kind as `src`. */
export function allocPixels(src: PixelData, length: number): PixelData {
  return src instanceof Float32Array ? new Float32Array(length) : Buffer.alloc(length);
}

/**
 * Write quantiser for pixel kernels: 8-bit data clamps and rounds to
 * bytes as before; float data passes through unclamped and unrounded,
 * so HDR highlights and sub-8-bit detail survive the kernel exactly.
 */
export function quantizer(src: PixelData): (value: number) => number {
  return src instanceof Float32Array
    ? (value) => value
    : (value) => Math.max(0, Math.min(255, Math.round(value)));
}

export interface LayerPixels {
  /** 8-bit preview bytes, or encoded float when the layer has a master. */
  data: PixelData;
  width: number;
  height: number;
  float: boolean;
  /** Layer fields to spread over the layer after editing `data`. */
  commit: (data: PixelData) => Promise<Partial<FloatMasterLayer>>;
}

/**
 * Load a layer's editable pixels: the float master in encoded tool
 * space when one exists, the 8-bit preview otherwise. Commit writes
 * the master and regenerates the preview, or writes the preview alone
 * for 8-bit layers. A master whose size disagrees with the preview is
 * a desync and refuses rather than silently spending the HDR values.
 */
export async function loadLayerPixels(layer: FloatMasterLayer): Promise<LayerPixels> {
  const master = masterPixels(layer);
  const preview = await sharp(Buffer.from(layer.pngBase64, 'base64'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (!master) {
    return {
      data: preview.data,
      width: preview.info.width,
      height: preview.info.height,
      float: false,
      commit: async (data) => ({
        pngBase64: (
          await sharp(Buffer.from(data as Buffer), {
            raw: { width: preview.info.width, height: preview.info.height, channels: 4 },
          })
            .png()
            .toBuffer()
        ).toString('base64'),
      }),
    };
  }
  if (master.width !== preview.info.width || master.height !== preview.info.height)
    throw new Error(
      `Layer float master is ${master.width}x${master.height} but its preview is ` +
        `${preview.info.width}x${preview.info.height} — refusing to edit a desynced layer.`,
    );
  const bitDepth = layer.floatMasterBitDepth ?? 32;
  const encoded = encodedToolPixels(master.rgba);
  return {
    data: encoded,
    width: master.width,
    height: master.height,
    float: true,
    commit: async (data) => {
      const edited = data as Float32Array;
      const rgba = linearFromToolPixels(edited);
      // Channels the tool did not move keep their exact master
      // values, not an encoded-space round trip of them.
      const original = encodedToolPixels(master.rgba);
      for (let at = 0; at < rgba.length; at++)
        if (edited[at] === original[at]) rgba[at] = master.rgba[at] ?? 0;
      return masterFields(rgba, master.width, master.height, bitDepth);
    },
  };
}

/**
 * True for 16-bit integer PNG/TIFF bytes (the JXL/RAW decode shape),
 * classic or BigTIFF. A 16-bit half-float TIFF is not this: it is a
 * float master (see `floatMasterFromTiff`), headroom included.
 */
export function isDepth16Image(bytes: Uint8Array): boolean {
  const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (
    bytes.length >= 26 &&
    pngSignature.every((byte, i) => bytes[i] === byte) &&
    String.fromCharCode(...bytes.subarray(12, 16)) === 'IHDR'
  )
    return bytes[24] === 16;
  const tiff = floatTiffInfo(bytes);
  return tiff?.bitsPerSample === 16 && tiff.sampleFormat === 1;
}

/**
 * Canonical float master for IEEE-float TIFF bytes (32-bit float or
 * 16-bit half, gray/RGB/RGBA, chunky/planar, either byte order):
 * normalised to the one master layout the document model stores, at
 * document depth 32 so headroom outside 0..1 survives. Null when the
 * bytes are not a float TIFF; a float TIFF the reader cannot decode
 * exactly (compressed, tiled, >4 samples) refuses by name rather
 * than landing as a clamped 8-bit document.
 */
export function floatMasterFromTiff(bytes: Buffer): {
  master: Buffer;
  width: number;
  height: number;
  bitDepth: 32;
} | null {
  const info = floatTiffInfo(bytes);
  if (!info || info.sampleFormat !== 3) return null;
  if (info.bitsPerSample !== 32 && info.bitsPerSample !== 16) return null;
  const pixels = floatTiffPixels(bytes);
  if (!pixels)
    throw new Error(
      `float TIFF (${info.bitsPerSample}-bit, ${info.samplesPerPixel} samples/pixel, ` +
        `compression ${info.compression}, planar ${info.planarConfiguration}) is not ` +
        'readable exactly — refusing to spend its HDR headroom on an 8-bit guess.',
    );
  if (!floatHeadroom(pixels.rgba).finite)
    throw new Error(
      'float TIFF holds a non-finite sample (NaN/Infinity) — refusing ' +
        'rather than poisoning the float master and its preview.',
    );
  return {
    master: floatTiff(pixels.width, pixels.height, pixels.rgba),
    width: pixels.width,
    height: pixels.height,
    bitDepth: 32,
  };
}

/** Deepest master depth a layer stack carries; 8 when none does. */
export function documentBitDepth(layers: FloatMasterLayer[]): 8 | 16 | 32 {
  let depth: 8 | 16 | 32 = 8;
  for (const layer of layers)
    if (layer.floatTiffBase64)
      depth = Math.max(depth, layer.floatMasterBitDepth ?? 32) as 8 | 16 | 32;
  return depth;
}

/**
 * Document depth follows the deepest master it carries. Raise-only:
 * deleting or replacing the last float layer does not demote the
 * document mode the user is working in (Photoshop keeps the mode);
 * explicit bit-depth conversion is the demotion path.
 */
export function raiseDocumentBitDepth<
  T extends { bitDepth?: 8 | 16 | 32 | undefined; layers: FloatMasterLayer[] },
>(doc: T): T {
  const depth = documentBitDepth(doc.layers);
  if (depth > (doc.bitDepth ?? 8)) doc.bitDepth = depth;
  return doc;
}

/**
 * Linear float master TIFF for 16-bit integer PNG/TIFF bytes, at full
 * uint16 precision; null when the bytes are not a 16-bit image. The
 * sRGB-encoded source values linearise, so encoding back to 16-bit
 * reproduces the source samples.
 */
export async function depth16MasterTiff(bytes: Buffer): Promise<Buffer | null> {
  if (!isDepth16Image(bytes)) return null;
  // rgb16 keeps the pipeline at ushort depth; the default sRGB
  // conversion would spend the depth to 8-bit before raw output.
  const { data, info } = await sharp(bytes)
    .toColourspace('rgb16')
    .ensureAlpha()
    .raw({ depth: 'ushort' })
    .toBuffer({ resolveWithObject: true });
  const samples = new Uint16Array(data.buffer, data.byteOffset, data.byteLength / 2);
  if (info.channels !== 4 || samples.length !== info.width * info.height * 4)
    throw new Error(
      `16-bit decode produced ${info.channels} channels for ${info.width}x${info.height} — ` +
        'refusing to spend its depth guessing a layout.',
    );
  const rgba = new Float32Array(samples.length);
  for (let at = 0; at < samples.length; at += 4) {
    for (let channel = 0; channel < 3; channel++)
      rgba[at + channel] = srgbToLinear((samples[at + channel] ?? 0) / 65535);
    rgba[at + 3] = (samples[at + 3] ?? 0) / 65535;
  }
  return floatTiff(info.width, info.height, rgba);
}

/** 16-bit sRGB-encoded samples for linear float pixels (clamped). */
export function encoded16Samples(rgba: Float32Array): Uint16Array {
  const out = new Uint16Array(rgba.length);
  for (let at = 0; at < rgba.length; at += 4) {
    for (let channel = 0; channel < 3; channel++)
      out[at + channel] = Math.round(
        Math.min(1, Math.max(0, linearToSrgbEncoded(rgba[at + channel] ?? 0))) * 65535,
      );
    out[at + 3] = Math.round(Math.min(1, Math.max(0, rgba[at + 3] ?? 0)) * 65535);
  }
  return out;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function pngChunk(type: string, data: Buffer): Buffer {
  const chunk = Buffer.alloc(12 + data.length);
  chunk.writeUInt32BE(data.length, 0);
  chunk.write(type, 4, 'ascii');
  data.copy(chunk, 8);
  let crc = 0xffffffff;
  for (let i = 4; i < 8 + data.length; i++)
    crc = (CRC_TABLE[(crc ^ (chunk[i] ?? 0)) & 0xff] ?? 0) ^ (crc >>> 8);
  chunk.writeUInt32BE((crc ^ 0xffffffff) >>> 0, 8 + data.length);
  return chunk;
}

/** 16-bit RGBA PNG (colour type 6, filter-none rows, big-endian). */
function png16(samples: Uint16Array, width: number, height: number): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 16;
  ihdr[9] = 6;
  const rows = Buffer.alloc(height * (1 + width * 8));
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width * 4; x++)
      rows.writeUInt16BE(samples[y * width * 4 + x] ?? 0, y * (1 + width * 8) + 1 + x * 2);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(rows)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/** 16-bit RGBA TIFF, same single-strip layout as the float writer. */
function tiff16(samples: Uint16Array, width: number, height: number): Buffer {
  const pixelBytes = samples.length * 2;
  const dataOffset = 8;
  const ifdOffset = dataOffset + pixelBytes;
  const extraOffset = ifdOffset + 2 + 12 * 12 + 4;
  const entries: Array<[number, number, number, number]> = [
    [256, 4, 1, width],
    [257, 4, 1, height],
    [258, 3, 4, extraOffset],
    [259, 3, 1, 1],
    [262, 3, 1, 2],
    [273, 4, 1, dataOffset],
    [277, 3, 1, 4],
    [278, 4, 1, height],
    [279, 4, 1, pixelBytes],
    [284, 3, 1, 1],
    [338, 3, 1, 2],
    [339, 3, 4, extraOffset + 8],
  ];
  const out = Buffer.alloc(extraOffset + 16);
  out.write('II', 0, 'ascii');
  out.writeUInt16LE(42, 2);
  out.writeUInt32LE(ifdOffset, 4);
  Buffer.from(samples.buffer, samples.byteOffset, pixelBytes).copy(out, dataOffset);
  out.writeUInt16LE(entries.length, ifdOffset);
  entries.forEach(([tag, type, count, value], i) => {
    const at = ifdOffset + 2 + i * 12;
    out.writeUInt16LE(tag, at);
    out.writeUInt16LE(type, at + 2);
    out.writeUInt32LE(count, at + 4);
    if (type === 3 && count === 1) out.writeUInt16LE(value, at + 8);
    else out.writeUInt32LE(value, at + 8);
  });
  out.writeUInt32LE(0, ifdOffset + 2 + entries.length * 12);
  for (let i = 0; i < 4; i++) {
    out.writeUInt16LE(16, extraOffset + i * 2);
    out.writeUInt16LE(1, extraOffset + 8 + i * 2);
  }
  return out;
}

/**
 * Encode linear float pixels as a real 16-bit PNG or TIFF. Written
 * directly: sharp's raw ushort input byte-splits samples, and its
 * default pipeline converts to 8-bit sRGB.
 */
export async function encodeDepth16(
  rgba: Float32Array,
  width: number,
  height: number,
  format: 'png' | 'tiff',
): Promise<Buffer> {
  const samples = encoded16Samples(rgba);
  return format === 'png' ? png16(samples, width, height) : tiff16(samples, width, height);
}

export interface CompositeLayer extends FloatMasterLayer {
  visible: boolean;
  opacity: number;
}

/**
 * Composite visible layers bottom-up in linear float (normal blend,
 * opacity, unassociated alpha) — the single-source primitive behind
 * bit-depth conversion, where mask/styles/blend stay on the layer
 * and must not bake in. A layer's float master is its source of
 * truth; layers without one contribute their preview linearised
 * from sRGB. The full stack composite of record is image-core
 * `compositeFloatLayers`.
 */
async function layerFloatRgba(
  layer: CompositeLayer,
  width: number,
  height: number,
): Promise<Float32Array> {
  const master = masterPixels(layer);
  if (master && (master.width !== width || master.height !== height))
    throw new Error(
      `Layer float master is ${master.width}x${master.height} but the document is ` +
        `${width}x${height} — refusing to composite its clamped preview and spend the HDR values.`,
    );
  if (master) return master.rgba;
  const { data, info } = await sharp(Buffer.from(layer.pngBase64, 'base64'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const rgba = new Float32Array(width * height * 4);
  if (info.width === width && info.height === height)
    for (let at = 0; at < rgba.length; at += 4) {
      for (let channel = 0; channel < 3; channel++)
        rgba[at + channel] = srgbToLinear((data[at + channel] ?? 0) / 255);
      rgba[at + 3] = (data[at + 3] ?? 0) / 255;
    }
  return rgba;
}

export async function compositeFloatRgba(
  layers: CompositeLayer[],
  width: number,
  height: number,
): Promise<Float32Array> {
  const out = new Float32Array(width * height * 4);
  for (const layer of layers) {
    if (!layer.visible) continue;
    const rgba = await layerFloatRgba(layer, width, height);
    const opacity = Math.min(1, Math.max(0, layer.opacity));
    for (let at = 0; at < out.length; at += 4) {
      const sourceAlpha = Math.min(1, Math.max(0, rgba[at + 3] ?? 0)) * opacity;
      const destAlpha = out[at + 3] ?? 0;
      const alpha = sourceAlpha + destAlpha * (1 - sourceAlpha);
      for (let channel = 0; channel < 3; channel++) {
        const source = (rgba[at + channel] ?? 0) * sourceAlpha;
        const dest = (out[at + channel] ?? 0) * destAlpha * (1 - sourceAlpha);
        out[at + channel] = alpha > 0 ? (source + dest) / alpha : 0;
      }
      out[at + 3] = alpha;
    }
  }
  return out;
}

/**
 * Bilinear resample of linear float pixels through an output->source
 * coordinate map (null = transparent). Integer coordinates sample
 * exactly, so crop/flip/rotate permutations lose nothing; values
 * outside 0..1 survive because no 8-bit stage is involved.
 */
export function resampleFloatRgba(
  source: MasterPixels,
  width: number,
  height: number,
  map: (x: number, y: number) => [number, number] | null,
): Float32Array {
  const out = new Float32Array(width * height * 4);
  const sample = (u: number, v: number, channel: number): number => {
    const x0 = Math.floor(u);
    const y0 = Math.floor(v);
    const fx = u - x0;
    const fy = v - y0;
    let total = 0;
    for (const [dx, dy, weight] of [
      [0, 0, (1 - fx) * (1 - fy)],
      [1, 0, fx * (1 - fy)],
      [0, 1, (1 - fx) * fy],
      [1, 1, fx * fy],
    ] as const) {
      const x = x0 + dx;
      const y = y0 + dy;
      if (x < 0 || y < 0 || x >= source.width || y >= source.height) continue;
      total += (source.rgba[(y * source.width + x) * 4 + channel] ?? 0) * weight;
    }
    return total;
  };
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const mapped = map(x, y);
      if (!mapped) continue;
      const at = (y * width + x) * 4;
      for (let channel = 0; channel < 4; channel++)
        out[at + channel] = sample(mapped[0], mapped[1], channel);
    }
  return out;
}

/**
 * Convert one layer to a document bit depth. 8 drops the master (the
 * preview cache is the layer); 16 clamps master values into the
 * encoded range; 32 keeps them. Raster layers without a master gain
 * one from their preview when the document deepens; parametric layers
 * (text/shape/fill/adjustment) keep rendering their preview and only
 * convert a master they already carry.
 */
export async function convertLayerBitDepth<
  T extends FloatMasterLayer & { kind?: string | undefined },
>(layer: T, bitDepth: 8 | 16 | 32, width: number, height: number): Promise<T> {
  const master = masterPixels(layer);
  if (bitDepth === 8)
    return { ...layer, floatTiffBase64: undefined, floatMasterBitDepth: undefined };
  const parametric = layer.kind !== undefined && layer.kind !== 'raster' && layer.kind !== 'smart';
  if (!master && parametric) return layer;
  const rgba =
    master && master.width === width && master.height === height
      ? new Float32Array(master.rgba)
      : await compositeFloatRgba([{ ...layer, visible: true, opacity: 1 }], width, height);
  if (bitDepth === 16)
    // 16-bit integer range: colour and alpha alike clamp into 0..1,
    // so the master, its preview and a 16-bit export agree.
    for (let at = 0; at < rgba.length; at++) rgba[at] = Math.min(1, Math.max(0, rgba[at] ?? 0));
  return { ...layer, ...(await masterFields(rgba, width, height, bitDepth)) };
}
