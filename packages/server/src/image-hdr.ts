/**
 * HDR intermediates for external image decoders (PLAN 27/30 tranche):
 * a 32-bit IEEE-float TIFF writer (the decoded intermediate that can
 * carry values outside 0..1, which 16-bit PNG cannot), its fail-closed
 * reader for verification, and ISO 21496-1 gain-map composition for
 * HEIC auxiliary images carrying `hdrgm` XMP metadata.
 *
 * Float TIFF layout: little-endian, one strip, RGBA, BitsPerSample
 * 32x4, SampleFormat 3 (IEEE float) x4, ExtraSamples 2 (unassociated
 * alpha) — libvips/sharp reads it as depth `float`, space `scrgb`
 * (linear sRGB primaries), so writers here supply linear-light RGB.
 */
import sharp from 'sharp';

/** Encode linear RGBA float pixels (values may exceed 0..1) as TIFF. */
export function floatTiff(width: number, height: number, rgba: Float32Array): Buffer {
  if (width < 1 || height < 1 || rgba.length !== width * height * 4)
    throw new Error(
      `float TIFF needs width*height*4 samples, got ${rgba.length} for ${width}x${height}.`,
    );
  const pixelBytes = rgba.length * 4;
  const dataOffset = 8;
  const ifdOffset = dataOffset + pixelBytes;
  const entries: Array<[tag: number, type: number, count: number, value: number]> = [];
  const extraOffset = ifdOffset + 2 + 12 * 12 + 4;
  const bitsOffset = extraOffset;
  const formatOffset = extraOffset + 8;
  const Short = 3;
  const Long = 4;
  entries.push(
    [256, Long, 1, width], // ImageWidth
    [257, Long, 1, height], // ImageLength
    [258, Short, 4, bitsOffset], // BitsPerSample
    [259, Short, 1, 1], // Compression: none
    [262, Short, 1, 2], // Photometric: RGB
    [273, Long, 1, dataOffset], // StripOffsets
    [277, Short, 1, 4], // SamplesPerPixel
    [278, Long, 1, height], // RowsPerStrip
    [279, Long, 1, pixelBytes], // StripByteCounts
    [284, Short, 1, 1], // PlanarConfiguration: chunky
    [338, Short, 1, 2], // ExtraSamples: unassociated alpha
    [339, Short, 4, formatOffset], // SampleFormat
  );
  const out = Buffer.alloc(formatOffset + 8);
  out.write('II', 0, 'ascii');
  out.writeUInt16LE(42, 2);
  out.writeUInt32LE(ifdOffset, 4);
  Buffer.from(rgba.buffer, rgba.byteOffset, pixelBytes).copy(out, dataOffset);
  out.writeUInt16LE(entries.length, ifdOffset);
  entries.forEach(([tag, type, count, value], i) => {
    const at = ifdOffset + 2 + i * 12;
    out.writeUInt16LE(tag, at);
    out.writeUInt16LE(type, at + 2);
    out.writeUInt32LE(count, at + 4);
    if (type === Short && count === 1) out.writeUInt16LE(value, at + 8);
    else out.writeUInt32LE(value, at + 8);
  });
  out.writeUInt32LE(0, ifdOffset + 2 + entries.length * 12);
  for (let i = 0; i < 4; i++) {
    out.writeUInt16LE(32, bitsOffset + i * 2);
    out.writeUInt16LE(3, formatOffset + i * 2);
  }
  return out;
}

export interface FloatTiffInfo {
  width: number;
  height: number;
  bitsPerSample: number;
  /** TIFF SampleFormat of the first sample; 3 = IEEE float. */
  sampleFormat: number;
  /** Byte offset of the single pixel strip. */
  stripOffset: number;
  stripByteCounts: number;
}

/** Parse the first IFD of TIFF bytes; null when not a readable TIFF. */
export function floatTiffInfo(bytes: Uint8Array): FloatTiffInfo | null {
  const view = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.length < 8) return null;
  const little = view.toString('ascii', 0, 2) === 'II';
  if (!little && view.toString('ascii', 0, 2) !== 'MM') return null;
  const u16 = (at: number) => (little ? view.readUInt16LE(at) : view.readUInt16BE(at));
  const u32 = (at: number) => (little ? view.readUInt32LE(at) : view.readUInt32BE(at));
  if (u16(2) !== 42) return null;
  const ifd = u32(4);
  if (ifd + 2 > view.length) return null;
  const count = u16(ifd);
  const tags = new Map<number, { type: number; count: number; valueAt: number }>();
  for (let i = 0; i < count; i++) {
    const at = ifd + 2 + i * 12;
    if (at + 12 > view.length) return null;
    tags.set(u16(at), { type: u16(at + 2), count: u32(at + 4), valueAt: at + 8 });
  }
  const scalar = (tag: number): number | null => {
    const entry = tags.get(tag);
    if (!entry) return null;
    if (entry.type === 3) return u16(entry.count === 1 ? entry.valueAt : u32(entry.valueAt));
    if (entry.type === 4) return u32(entry.count === 1 ? entry.valueAt : u32(entry.valueAt));
    return null;
  };
  const width = scalar(256);
  const height = scalar(257);
  const bitsPerSample = scalar(258);
  const sampleFormat = scalar(339);
  const stripOffset = scalar(273);
  const stripByteCounts = scalar(279);
  if (
    width === null ||
    height === null ||
    bitsPerSample === null ||
    sampleFormat === null ||
    stripOffset === null ||
    stripByteCounts === null
  )
    return null;
  return { width, height, bitsPerSample, sampleFormat, stripOffset, stripByteCounts };
}

/**
 * ISO 21496-1 gain-map metadata as carried in `hdrgm` XMP. Per-channel
 * fields hold one value (applied to all channels) or three (RGB).
 * GainMapMin/Max are log2 gain bounds; offsets are linear-light.
 */
export interface GainMapMetadata {
  baseRenditionIsHdr: boolean;
  gainMapMin: number[];
  gainMapMax: number[];
  gamma: number[];
  offsetSdr: number[];
  offsetHdr: number[];
  hdrCapacityMin: number;
  hdrCapacityMax: number;
}

function hdrgmAttr(xmp: string, name: string): string | null {
  const match = new RegExp(`hdrgm:${name}\\s*=\\s*"([^"]*)"`).exec(xmp);
  if (match) return match[1] ?? null;
  const element = new RegExp(`<hdrgm:${name}>([^<]*)</hdrgm:${name}>`).exec(xmp);
  return element?.[1] ?? null;
}

function channelValues(xmp: string, name: string, fallback: number): number[] {
  const raw = hdrgmAttr(xmp, name);
  if (raw === null) return [fallback];
  const values = raw
    .split(/[,\s]+/)
    .filter((part) => part.length > 0)
    .map((part) => Number(part));
  if (
    (values.length !== 1 && values.length !== 3) ||
    values.some((value) => !Number.isFinite(value))
  )
    throw new Error(`gain-map metadata hdrgm:${name}="${raw}" is not 1 or 3 finite numbers.`);
  return values;
}

function scalarValue(xmp: string, name: string, fallback: number): number {
  const raw = hdrgmAttr(xmp, name);
  if (raw === null) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value))
    throw new Error(`gain-map metadata hdrgm:${name}="${raw}" is not a finite number.`);
  return value;
}

/**
 * Parse `hdrgm` gain-map metadata from XMP text. Null when the XMP
 * carries no gain-map metadata at all; throws when it carries some
 * but malformed — a claimed HDR rendition is never silently dropped.
 */
export function parseGainMapXmp(xmp: string): GainMapMetadata | null {
  if (!xmp.includes('hdrgm:')) return null;
  const base = hdrgmAttr(xmp, 'BaseRenditionIsHDR');
  const metadata: GainMapMetadata = {
    baseRenditionIsHdr: base === 'True' || base === 'true' || base === '1',
    gainMapMin: channelValues(xmp, 'GainMapMin', 0),
    gainMapMax: channelValues(xmp, 'GainMapMax', 1),
    gamma: channelValues(xmp, 'Gamma', 1),
    offsetSdr: channelValues(xmp, 'OffsetSDR', 1 / 64),
    offsetHdr: channelValues(xmp, 'OffsetHDR', 1 / 64),
    hdrCapacityMin: scalarValue(xmp, 'HDRCapacityMin', 0),
    hdrCapacityMax: scalarValue(xmp, 'HDRCapacityMax', 1),
  };
  if (metadata.gamma.some((gamma) => gamma <= 0))
    throw new Error('gain-map metadata hdrgm:Gamma must be positive.');
  return metadata;
}

/** sRGB electro-optical transfer: encoded 0..1 to linear light. */
export function srgbToLinear(encoded: number): number {
  return encoded <= 0.04045 ? encoded / 12.92 : ((encoded + 0.055) / 1.055) ** 2.4;
}

const channelAt = (values: number[], channel: number): number =>
  values[Math.min(channel, values.length - 1)] ?? 0;

/**
 * Compose the full HDR rendition (display capacity at or above
 * HDRCapacityMax, weight 1) from an SDR base and a gain map, per
 * ISO 21496-1: log2 gain interpolates GainMapMin..GainMapMax by the
 * gamma-decoded gain sample, and
 * HDR = (SDR_linear + OffsetSDR) * 2^logGain - OffsetHDR.
 * Inputs are encoded base RGBA (0..1) and encoded gain samples
 * (0..1, 1 or 3 channels); output is linear RGBA float.
 */
export function composeGainMapPixels(
  baseEncoded: Float32Array,
  gainEncoded: Float32Array,
  gainChannels: 1 | 3,
  metadata: GainMapMetadata,
): Float32Array {
  const pixels = baseEncoded.length / 4;
  if (!Number.isInteger(pixels) || gainEncoded.length !== pixels * gainChannels)
    throw new Error(
      `gain-map composition needs matching base/gain pixels, got ${baseEncoded.length} base ` +
        `samples and ${gainEncoded.length} gain samples (${gainChannels} channels).`,
    );
  const out = new Float32Array(baseEncoded.length);
  for (let pixel = 0; pixel < pixels; pixel++) {
    for (let channel = 0; channel < 3; channel++) {
      const gainSample =
        gainEncoded[pixel * gainChannels + (gainChannels === 1 ? 0 : channel)] ?? 0;
      const decoded = Math.min(1, Math.max(0, gainSample)) ** channelAt(metadata.gamma, channel);
      const logGain =
        channelAt(metadata.gainMapMin, channel) * (1 - decoded) +
        channelAt(metadata.gainMapMax, channel) * decoded;
      const sdrLinear = srgbToLinear(baseEncoded[pixel * 4 + channel] ?? 0);
      out[pixel * 4 + channel] =
        (sdrLinear + channelAt(metadata.offsetSdr, channel)) * 2 ** logGain -
        channelAt(metadata.offsetHdr, channel);
    }
    out[pixel * 4 + 3] = baseEncoded[pixel * 4 + 3] ?? 1;
  }
  return out;
}

/**
 * Compose a decoded HEIC base PNG with its gain-map auxiliary PNG
 * into a linear float TIFF. Sharp raw float samples are on a 0..255
 * scale with sub-8-bit precision preserved from 16-bit sources.
 * The base is converted to sRGB primaries (its transfer curve is the
 * sRGB curve for both sRGB and Display P3 bases); the gain map is
 * resampled to base size, as gain maps commonly ship at half size.
 */
export async function composeHeicGainMap(
  basePng: Buffer,
  gainPng: Buffer,
  metadata: GainMapMetadata,
): Promise<Buffer> {
  const baseMeta = await sharp(basePng).metadata();
  const gainMeta = await sharp(gainPng).metadata();
  const width = baseMeta.width ?? 0;
  const height = baseMeta.height ?? 0;
  if (width < 1 || height < 1)
    throw new Error('gain-map composition: decoded HEIC base has no dimensions.');
  const gainChannels: 1 | 3 = (gainMeta.channels ?? 3) === 1 ? 1 : 3;
  const base = await sharp(basePng)
    .toColourspace('srgb')
    .ensureAlpha()
    .raw({ depth: 'float' })
    .toBuffer({ resolveWithObject: true });
  const gain = await sharp(gainPng)
    .resize(width, height)
    .raw({ depth: 'float' })
    .toBuffer({ resolveWithObject: true });
  const baseEncoded = new Float32Array(width * height * 4);
  const baseSamples = new Float32Array(base.data.buffer, base.data.byteOffset, width * height * 4);
  baseEncoded.set(baseSamples.map((sample) => sample / 255));
  const gainEncoded = new Float32Array(width * height * gainChannels);
  const gainSamples = new Float32Array(
    gain.data.buffer,
    gain.data.byteOffset,
    width * height * gain.info.channels,
  );
  for (let pixel = 0; pixel < width * height; pixel++)
    for (let channel = 0; channel < gainChannels; channel++)
      gainEncoded[pixel * gainChannels + channel] =
        (gainSamples[pixel * gain.info.channels + channel] ?? 0) / 255;
  return floatTiff(
    width,
    height,
    composeGainMapPixels(baseEncoded, gainEncoded, gainChannels, metadata),
  );
}
