/**
 * HDR intermediates for external image decoders (PLAN 27/30 tranche):
 * a 32-bit IEEE-float TIFF writer (the decoded intermediate that can
 * carry values outside 0..1, which 16-bit PNG cannot), its fail-closed
 * reader for verification, gain-map composition for HEIC auxiliary
 * images (ISO 21496-1 `hdrgm` XMP, binary `tmap` item metadata, and
 * Apple MakerNote headroom), EXR chromaticity conversion to linear
 * sRGB, and the float layer master helpers the document model stores.
 *
 * Float TIFF layout: little-endian, one strip, RGBA, BitsPerSample
 * 32x4, SampleFormat 3 (IEEE float) x4, ExtraSamples 2 (unassociated
 * alpha) — libvips/sharp reads it as depth `float`, space `scrgb`
 * (linear sRGB primaries), so writers here supply linear-light RGB.
 */
import sharp from 'sharp';

/** Headroom facts of linear float RGBA: how far past SDR white/black. */
export function floatHeadroom(rgba: Float32Array): {
  min: number;
  max: number;
  /** Pixels with any RGB channel above 1 (HDR highlight headroom). */
  aboveWhite: number;
  /** Pixels with any RGB channel below 0. */
  belowBlack: number;
  finite: boolean;
} {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  let aboveWhite = 0;
  let belowBlack = 0;
  let finite = true;
  for (let at = 0; at + 3 < rgba.length; at += 4) {
    let above = false;
    let below = false;
    for (let channel = 0; channel < 3; channel++) {
      const value = rgba[at + channel] ?? 0;
      if (!Number.isFinite(value)) finite = false;
      else {
        min = Math.min(min, value);
        max = Math.max(max, value);
        if (value > 1) above = true;
        if (value < 0) below = true;
      }
    }
    if (above) aboveWhite++;
    if (below) belowBlack++;
  }
  return {
    min: min === Number.POSITIVE_INFINITY ? 0 : min,
    max: max === Number.NEGATIVE_INFINITY ? 0 : max,
    aboveWhite,
    belowBlack,
    finite,
  };
}

/** Encode linear RGBA float pixels (values may exceed 0..1) as TIFF. */
export function floatTiff(width: number, height: number, rgba: Float32Array): Buffer {
  if (width < 1 || height < 1 || rgba.length !== width * height * 4)
    throw new Error(
      `float TIFF needs width*height*4 samples, got ${rgba.length} for ${width}x${height}.`,
    );
  // A non-finite sample poisons every composite, preview and export
  // downstream; refuse at the one writer every float master passes.
  for (let i = 0; i < rgba.length; i++)
    if (!Number.isFinite(rgba[i]))
      throw new Error(
        'float master holds a non-finite sample (NaN/Infinity) — refusing ' +
          'rather than poisoning the document and its preview.',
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
  /** TIFF SampleFormat of the first sample; 3 = IEEE float, 1 = uint. */
  sampleFormat: number;
  /** Byte offset of the first pixel strip. */
  stripOffset: number;
  stripByteCounts: number;
  /** Samples per pixel (1 gray, 2 gray+alpha, 3 RGB, 4 RGBA, ...). */
  samplesPerPixel: number;
  /** 1 = chunky (interleaved), 2 = planar (per-channel strips). */
  planarConfiguration: number;
  /** TIFF compression; 1 = none. */
  compression: number;
  rowsPerStrip: number;
  stripOffsets: number[];
  stripByteCountList: number[];
  littleEndian: boolean;
  /** True for BigTIFF (magic 43, 64-bit offsets). */
  bigTiff: boolean;
}

/**
 * Parse the first IFD of classic or BigTIFF bytes; null when not a
 * readable TIFF. Tag defaults follow the TIFF specification
 * (SampleFormat 1, SamplesPerPixel 1, PlanarConfiguration 1,
 * Compression 1, RowsPerStrip = height), so an integer TIFF that
 * omits SampleFormat still reports its depth instead of vanishing.
 */
export function floatTiffInfo(bytes: Uint8Array): FloatTiffInfo | null {
  const view = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.length < 8) return null;
  const little = view.toString('ascii', 0, 2) === 'II';
  if (!little && view.toString('ascii', 0, 2) !== 'MM') return null;
  const u16 = (at: number) => (little ? view.readUInt16LE(at) : view.readUInt16BE(at));
  const u32 = (at: number) => (little ? view.readUInt32LE(at) : view.readUInt32BE(at));
  const u64 = (at: number) => Number(little ? view.readBigUInt64LE(at) : view.readBigUInt64BE(at));
  const magic = u16(2);
  if (magic !== 42 && magic !== 43) return null;
  const big = magic === 43;
  if (big && (view.length < 16 || u16(4) !== 8 || u16(6) !== 0)) return null;
  const ifd = big ? u64(8) : u32(4);
  const entrySize = big ? 20 : 12;
  const countBytes = big ? 8 : 2;
  if (ifd + countBytes > view.length) return null;
  const count = big ? u64(ifd) : u16(ifd);
  if (count > 512) return null;
  const tags = new Map<number, { type: number; count: number; valueAt: number }>();
  for (let i = 0; i < count; i++) {
    const at = ifd + countBytes + i * entrySize;
    if (at + entrySize > view.length) return null;
    tags.set(u16(at), {
      type: u16(at + 2),
      count: big ? u64(at + 4) : u32(at + 4),
      valueAt: at + (big ? 12 : 8),
    });
  }
  // Inline capacity: 4 bytes classic, 8 BigTIFF. A SHORT pair fits
  // inline classic — reading it as an offset was a real misread.
  const inlineBytes = big ? 8 : 4;
  const typeBytes = (type: number) =>
    type === 3 ? 2 : type === 4 ? 4 : type === 16 || type === 17 || type === 18 ? 8 : 1;
  const values = (tag: number): number[] | null => {
    const entry = tags.get(tag);
    if (!entry || entry.count < 1 || entry.count > 1_000_000) return null;
    const size = typeBytes(entry.type);
    const total = size * entry.count;
    const base =
      total <= inlineBytes ? entry.valueAt : big ? u64(entry.valueAt) : u32(entry.valueAt);
    if (base + total > view.length) return null;
    const out: number[] = [];
    for (let i = 0; i < entry.count; i++) {
      const at = base + i * size;
      out.push(
        entry.type === 3
          ? u16(at)
          : entry.type === 4
            ? u32(at)
            : size === 8
              ? u64(at)
              : (view[at] ?? 0),
      );
    }
    return out;
  };
  const scalar = (tag: number): number | null => values(tag)?.[0] ?? null;
  const width = scalar(256);
  const height = scalar(257);
  const bitsPerSample = scalar(258);
  const stripOffsets = values(273);
  const stripByteCountList = values(279);
  if (
    width === null ||
    height === null ||
    bitsPerSample === null ||
    !stripOffsets?.length ||
    !stripByteCountList?.length ||
    width < 1 ||
    height < 1
  )
    return null;
  return {
    width,
    height,
    bitsPerSample,
    sampleFormat: scalar(339) ?? 1,
    stripOffset: stripOffsets[0] ?? 0,
    stripByteCounts: stripByteCountList[0] ?? 0,
    samplesPerPixel: scalar(277) ?? 1,
    planarConfiguration: scalar(284) ?? 1,
    compression: scalar(259) ?? 1,
    rowsPerStrip: scalar(278) ?? height,
    stripOffsets,
    stripByteCountList,
    littleEndian: little,
    bigTiff: big,
  };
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
  // Sign-preserving, the exact inverse of linearToSrgbEncoded, so
  // negative HDR channels survive an encoded-space round trip.
  if (encoded < 0) return -srgbToLinear(-encoded);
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
      // ISO 21496-1 unnormalises as sample^(1/gamma) (libavif:
      // gainMapLog2 = lerp(min, max, pow(encoded, 1/gamma))).
      const decoded =
        Math.min(1, Math.max(0, gainSample)) ** (1 / channelAt(metadata.gamma, channel));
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
async function encodedBaseAndGain(
  basePng: Buffer,
  gainPng: Buffer,
): Promise<{
  width: number;
  height: number;
  baseEncoded: Float32Array;
  gainEncoded: Float32Array;
  gainChannels: 1 | 3;
}> {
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
  return { width, height, baseEncoded, gainEncoded, gainChannels };
}

export async function composeHeicGainMap(
  basePng: Buffer,
  gainPng: Buffer,
  metadata: GainMapMetadata,
): Promise<Buffer> {
  const { width, height, baseEncoded, gainEncoded, gainChannels } = await encodedBaseAndGain(
    basePng,
    gainPng,
  );
  return floatTiff(
    width,
    height,
    composeGainMapPixels(baseEncoded, gainEncoded, gainChannels, metadata),
  );
}

/** Rec.709 OETF inverse: encoded 0..1 to linear light. */
export function rec709ToLinear(encoded: number): number {
  return encoded < 0.081 ? encoded / 4.5 : ((encoded + 0.099) / 1.099) ** (1 / 0.45);
}

/**
 * Apple HDR headroom from MakerNote tags 33 (HDRHeadroom) and 48
 * (HDRGain), per Apple's published piecewise formula. Headroom is
 * the ratio of HDR peak white to SDR white (1 = no HDR rendition).
 */
export function appleGainMapHeadroom(maker33: number, maker48: number): number {
  if (!Number.isFinite(maker33) || !Number.isFinite(maker48))
    throw new Error('Apple gain-map MakerNote values must be finite numbers.');
  const stops =
    maker33 < 1.0
      ? maker48 <= 0.01
        ? -20.0 * maker48 + 1.8
        : -0.101 * maker48 + 1.601
      : maker48 <= 0.01
        ? -70.0 * maker48 + 3.0
        : -0.303 * maker48 + 2.303;
  return 2 ** Math.max(stops, 0);
}

/**
 * Compose Apple's HDR rendition: the gain map is a single-channel
 * luminance map encoded with the Rec.709 transfer function, and
 * HDR = SDR_linear * (1 + (headroom - 1) * gain_linear) per channel.
 * Inputs are encoded base RGBA and encoded gain samples (0..1);
 * output is linear RGBA float with 1.0 as reference white.
 */
export function composeAppleGainMapPixels(
  baseEncoded: Float32Array,
  gainEncoded: Float32Array,
  headroom: number,
): Float32Array {
  const pixels = baseEncoded.length / 4;
  if (!Number.isInteger(pixels) || gainEncoded.length !== pixels)
    throw new Error(
      `Apple gain-map composition needs one gain sample per pixel, got ${baseEncoded.length} ` +
        `base samples and ${gainEncoded.length} gain samples.`,
    );
  if (!Number.isFinite(headroom) || headroom < 1)
    throw new Error(`Apple gain-map headroom ${headroom} is not a finite ratio at or above 1.`);
  const out = new Float32Array(baseEncoded.length);
  for (let pixel = 0; pixel < pixels; pixel++) {
    const gain = rec709ToLinear(Math.min(1, Math.max(0, gainEncoded[pixel] ?? 0)));
    const scale = 1 + (headroom - 1) * gain;
    for (let channel = 0; channel < 3; channel++)
      out[pixel * 4 + channel] = srgbToLinear(baseEncoded[pixel * 4 + channel] ?? 0) * scale;
    out[pixel * 4 + 3] = baseEncoded[pixel * 4 + 3] ?? 1;
  }
  return out;
}

export async function composeHeicAppleGainMap(
  basePng: Buffer,
  gainPng: Buffer,
  headroom: number,
): Promise<Buffer> {
  const { width, height, baseEncoded, gainEncoded, gainChannels } = await encodedBaseAndGain(
    basePng,
    gainPng,
  );
  const gain =
    gainChannels === 1
      ? gainEncoded
      : Float32Array.from({ length: width * height }, (_, pixel) => gainEncoded[pixel * 3] ?? 0);
  return floatTiff(width, height, composeAppleGainMapPixels(baseEncoded, gain, headroom));
}

/**
 * Parse the binary ISO 21496-1 metadata a HEIF `tmap` item carries
 * (62 bytes single-channel, 142 three-channel, all big-endian).
 * Throws on malformed data — a claimed gain map is never dropped.
 */
export function parseTmapMetadata(bytes: Uint8Array): GainMapMetadata {
  const view = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const fail = (why: string): never => {
    throw new Error(`tmap gain-map metadata is malformed: ${why}.`);
  };
  if (view.length < 22) fail(`only ${view.length} bytes`);
  if (view[0] !== 0) fail(`version ${view[0]} is not 0`);
  const minimumVersion = view.readUInt16BE(1);
  if (minimumVersion > 0) fail(`minimum_version ${minimumVersion} is not supported`);
  const flags = view[5] ?? 0;
  const multichannel = (flags & 0x80) !== 0;
  const channels = multichannel ? 3 : 1;
  if (view.length < 22 + channels * 40)
    fail(`${view.length} bytes for ${channels} channel group(s)`);
  const unsigned = (at: number): number => {
    const denominator = view.readUInt32BE(at + 4);
    if (denominator === 0) fail('a fraction has denominator 0');
    return view.readUInt32BE(at) / denominator;
  };
  const signed = (at: number): number => {
    const denominator = view.readUInt32BE(at + 4);
    if (denominator === 0) fail('a fraction has denominator 0');
    return view.readInt32BE(at) / denominator;
  };
  const baseHeadroom = unsigned(6);
  const alternateHeadroom = unsigned(14);
  const group = (offset: number) => ({
    min: signed(offset),
    max: signed(offset + 8),
    gamma: unsigned(offset + 16),
    baseOffset: signed(offset + 24),
    alternateOffset: signed(offset + 32),
  });
  const groups = Array.from({ length: channels }, (_, i) => group(22 + i * 40));
  if (groups.some((g) => g.gamma <= 0)) fail('gamma must be positive');
  return {
    // The base already holds the brighter rendition when its headroom
    // exceeds the alternate's; composing would darken to the SDR copy.
    baseRenditionIsHdr: baseHeadroom > alternateHeadroom,
    gainMapMin: groups.map((g) => g.min),
    gainMapMax: groups.map((g) => g.max),
    gamma: groups.map((g) => g.gamma),
    offsetSdr: groups.map((g) => g.baseOffset),
    offsetHdr: groups.map((g) => g.alternateOffset),
    hdrCapacityMin: baseHeadroom,
    hdrCapacityMax: alternateHeadroom,
  };
}

interface HeifBox {
  type: string;
  start: number;
  /** Offset of the box payload (after size/type, and largesize). */
  payload: number;
  end: number;
}

function heifBoxes(bytes: Buffer, start: number, end: number): HeifBox[] {
  const boxes: HeifBox[] = [];
  let at = start;
  while (at + 8 <= end) {
    let size = bytes.readUInt32BE(at);
    const type = bytes.toString('ascii', at + 4, at + 8);
    let payload = at + 8;
    if (size === 1) {
      if (at + 16 > end) break;
      size = Number(bytes.readBigUInt64BE(at + 8));
      payload = at + 16;
    } else if (size === 0) size = end - at;
    if (size < payload - at || at + size > end) break;
    boxes.push({ type, start: at, payload, end: at + size });
    at += size;
  }
  return boxes;
}

/** Compatible brands of a HEIF file's `ftyp` box; empty when absent. */
export function heifBrands(bytes: Uint8Array): string[] {
  const view = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ftyp = heifBoxes(view, 0, view.length).find((box) => box.type === 'ftyp');
  if (!ftyp) return [];
  const brands: string[] = [];
  for (let at = ftyp.payload; at + 4 <= ftyp.end; at += 4)
    brands.push(view.toString('ascii', at, at + 4));
  return brands;
}

/** HEIF `colr`/`nclx` colour coding (ITU-T H.273 code points). */
export interface HeifNclx {
  primaries: number;
  transfer: number;
  matrix: number;
  fullRange: boolean;
}

const HEIF_CONTAINERS = new Set(['meta', 'iprp', 'ipco', 'iinf', 'iloc', 'iref', 'grpl']);

/** First box of `type` under the HEIF container tree; never scans mdat. */
function findHeifBox(bytes: Uint8Array, type: string): HeifBox | null {
  const view = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const walk = (start: number, end: number): HeifBox | null => {
    for (const box of heifBoxes(view, start, end)) {
      if (box.type === type) return box;
      if (HEIF_CONTAINERS.has(box.type)) {
        const found = walk(box.payload + (box.type === 'meta' ? 4 : 0), box.end);
        if (found) return found;
      }
    }
    return null;
  };
  return walk(0, view.length);
}

/** The `nclx` coding of the first HEIF `colr` box; null when absent/ICC. */
export function heifNclx(bytes: Uint8Array): HeifNclx | null {
  const view = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const colr = findHeifBox(bytes, 'colr');
  if (!colr || colr.payload + 11 > colr.end) return null;
  if (view.toString('ascii', colr.payload, colr.payload + 4) !== 'nclx') return null;
  return {
    primaries: view.readUInt16BE(colr.payload + 4),
    transfer: view.readUInt16BE(colr.payload + 6),
    matrix: view.readUInt16BE(colr.payload + 8),
    fullRange: ((view[colr.payload + 10] ?? 0) & 0x80) !== 0,
  };
}

/**
 * Source luma bit depth from the `hvcC` HEVC decoder configuration
 * (bitDepthLumaMinus8); null when the box is absent or truncated.
 */
export function heifSourceBitDepth(bytes: Uint8Array): number | null {
  const view = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const hvcC = findHeifBox(bytes, 'hvcC');
  if (!hvcC || hvcC.payload + 21 > hvcC.end) return null;
  return 8 + ((view[hvcC.payload + 19] ?? 0) & 0x07);
}

/**
 * Fail-closed guard for a HEIC base that decodes without gain-map
 * composition (PLAN row 15): a PQ (transfer 16) / HLG (18) base
 * returned as a plain PNG would linearise as sRGB downstream and
 * crush its HDR headroom to SDR, and a >8-bit source the libheif
 * PNG writer emitted at 8 bits has already lost its depth — both
 * refuse by name instead of landing silently degraded. A composed
 * gain map and an SDR base at preserved depth pass.
 */
export function assertHeicBasePreserved(source: Uint8Array, basePngBitDepth: number | null): void {
  const nclx = heifNclx(source);
  if (nclx && (nclx.transfer === 16 || nclx.transfer === 18))
    throw new Error(
      `HEIC ${nclx.transfer === 16 ? 'PQ' : 'HLG'} HDR base without a composable ` +
        'gain map is not opened yet: the decoded PNG carries no HDR transfer ' +
        'signalling Dockflow can honour, so its values would linearise as sRGB ' +
        'and crush the HDR headroom to SDR — refusing rather than silently ' +
        'degrading it. Gain-map HEIC (ISO 21496-1 / Apple) opens as a float master.',
    );
  const sourceDepth = heifSourceBitDepth(source);
  if (sourceDepth !== null && sourceDepth > 8 && basePngBitDepth !== null && basePngBitDepth < 16)
    throw new Error(
      `HEIC ${sourceDepth}-bit source decoded to a ${basePngBitDepth}-bit PNG by ` +
        'the libheif writer — refusing the silently downconverted image instead ' +
        'of landing it at lost depth.',
    );
}

/**
 * Extract the item data of the first HEIF item of the given type
 * (`tmap`, `Exif`, ...) from the `meta` box: `iinf` names item types,
 * `iloc` locates extents in the file or in `idat`. Null when the file
 * has no such item; throws when the item exists but its extents are
 * unreadable, so a claimed gain map is never silently dropped.
 */
export function extractHeifItemData(bytes: Uint8Array, itemType: string): Buffer | null {
  const view = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const meta = heifBoxes(view, 0, view.length).find((box) => box.type === 'meta');
  if (!meta) return null;
  const children = heifBoxes(view, meta.payload + 4, meta.end);
  const find = (type: string) => children.find((box) => box.type === type);
  const iinf = find('iinf');
  const iloc = find('iloc');
  if (!iinf || !iloc) return null;
  const itemIds = new Set<number>();
  const iinfVersion = view[iinf.payload] ?? 0;
  const entryStart = iinf.payload + 4 + (iinfVersion === 0 ? 2 : 4);
  for (const infe of heifBoxes(view, entryStart, iinf.end)) {
    if (infe.type !== 'infe') continue;
    const version = view[infe.payload] ?? 0;
    if (version < 2) continue;
    const wide = version >= 3;
    const idAt = infe.payload + 4;
    const typeAt = idAt + (wide ? 4 : 2) + 2;
    if (typeAt + 4 > infe.end) continue;
    if (view.toString('ascii', typeAt, typeAt + 4) === itemType)
      itemIds.add(wide ? view.readUInt32BE(idAt) : view.readUInt16BE(idAt));
  }
  if (itemIds.size === 0) return null;
  const idat = find('idat');
  const version = view[iloc.payload] ?? 0;
  let at = iloc.payload + 4;
  const offsetSize = (view[at] ?? 0) >> 4;
  const lengthSize = (view[at] ?? 0) & 0x0f;
  const baseOffsetSize = (view[at + 1] ?? 0) >> 4;
  const indexSize = version === 1 || version === 2 ? (view[at + 1] ?? 0) & 0x0f : 0;
  at += 2;
  const readInt = (size: number): number => {
    let value = 0;
    for (let i = 0; i < size; i++) value = value * 256 + (view[at + i] ?? 0);
    at += size;
    return value;
  };
  const itemCount = version < 2 ? view.readUInt16BE(at) : view.readUInt32BE(at);
  at += version < 2 ? 2 : 4;
  for (let item = 0; item < itemCount; item++) {
    const itemId = version < 2 ? view.readUInt16BE(at) : view.readUInt32BE(at);
    at += version < 2 ? 2 : 4;
    const construction = version === 1 || version === 2 ? view.readUInt16BE(at) : 0;
    if (version === 1 || version === 2) at += 2;
    at += 2; // data_reference_index: 0 = this file
    const baseOffset = readInt(baseOffsetSize);
    const extentCount = view.readUInt16BE(at);
    at += 2;
    const extents: { offset: number; length: number }[] = [];
    for (let extent = 0; extent < extentCount; extent++) {
      if (indexSize > 0) readInt(indexSize);
      extents.push({ offset: readInt(offsetSize), length: readInt(lengthSize) });
    }
    if (!itemIds.has(itemId)) continue;
    const parts = extents.map(({ offset, length }) => {
      const from = construction === 1 ? (idat?.payload ?? -1) + offset : baseOffset + offset;
      const size = length === 0 ? view.length - from : length;
      if (from < 0 || size < 0 || from + size > view.length)
        throw new Error(
          `HEIF ${itemType} item extent [${from}, ${from + size}) is outside the file.`,
        );
      return view.subarray(from, from + size);
    });
    return Buffer.concat(parts);
  }
  throw new Error(`HEIF declares a ${itemType} item but iloc locates no data for it.`);
}

/**
 * Apple HDR headroom from EXIF bytes (the `Exif` item or heif-convert's
 * `.exif` file, with or without its offset prefix): walk TIFF IFD0 to
 * the Exif sub-IFD, read MakerNote (0x927C), then Apple tags 33/48.
 * Null when any step is absent; the pair must both be present.
 */
export function parseAppleMakerNoteHeadroom(exif: Uint8Array): number | null {
  const view = Buffer.from(exif.buffer, exif.byteOffset, exif.byteLength);
  let tiff = -1;
  for (let at = 0; at + 4 <= Math.min(view.length, 64); at++) {
    const magic = view.toString('ascii', at, at + 2);
    if (
      (magic === 'II' && view.readUInt16LE(at + 2) === 42) ||
      (magic === 'MM' && view.readUInt16BE(at + 2) === 42)
    ) {
      tiff = at;
      break;
    }
  }
  if (tiff < 0) return null;
  const little = view.toString('ascii', tiff, tiff + 2) === 'II';
  const u16 = (at: number) => (little ? view.readUInt16LE(at) : view.readUInt16BE(at));
  const u32 = (at: number) => (little ? view.readUInt32LE(at) : view.readUInt32BE(at));
  const typeSizes: Record<number, number> = {
    1: 1,
    2: 1,
    3: 2,
    4: 4,
    5: 8,
    7: 1,
    9: 4,
    10: 8,
    11: 4,
    12: 8,
  };
  const readIfd = (
    offset: number,
  ): Map<number, { type: number; count: number; valueAt: number }> => {
    const entries = new Map<number, { type: number; count: number; valueAt: number }>();
    const at = tiff + offset;
    if (offset <= 0 || at + 2 > view.length) return entries;
    const count = u16(at);
    for (let i = 0; i < count; i++) {
      const entry = at + 2 + i * 12;
      if (entry + 12 > view.length) break;
      const type = u16(entry + 2);
      const values = u32(entry + 4);
      const bytes = (typeSizes[type] ?? 1) * values;
      entries.set(u16(entry), {
        type,
        count: values,
        valueAt: bytes <= 4 ? entry + 8 : tiff + u32(entry + 8),
      });
    }
    return entries;
  };
  const ifd0 = readIfd(u32(tiff + 4));
  const exifPointer = ifd0.get(0x8769);
  const exifIfd = exifPointer ? readIfd(u32(exifPointer.valueAt)) : ifd0;
  const makerNote = exifIfd.get(0x927c) ?? ifd0.get(0x927c);
  if (!makerNote) return null;
  const note = view.subarray(makerNote.valueAt, makerNote.valueAt + makerNote.count);
  if (note.length < 14 || note.toString('ascii', 0, 9) !== 'Apple iOS') return null;
  // Apple MakerNote: 14-byte header ("Apple iOS\0\0\x01MM"), then a
  // big-endian IFD whose value offsets are relative to the note start.
  const noteLittle = note.toString('ascii', 12, 14) === 'II';
  const n16 = (at: number) => (noteLittle ? note.readUInt16LE(at) : note.readUInt16BE(at));
  const n32 = (at: number) => (noteLittle ? note.readUInt32LE(at) : note.readUInt32BE(at));
  const rational = (tag: number): number | null => {
    const count = n16(14);
    for (let i = 0; i < count; i++) {
      const entry = 16 + i * 12;
      if (entry + 12 > note.length || n16(entry) !== tag) continue;
      const type = n16(entry + 2);
      if (type === 10) {
        const at = n32(entry + 8);
        if (at + 8 > note.length) return null;
        const denominator = noteLittle ? note.readInt32LE(at + 4) : note.readInt32BE(at + 4);
        if (denominator === 0) return null;
        return (noteLittle ? note.readInt32LE(at) : note.readInt32BE(at)) / denominator;
      }
      if (type === 11)
        return noteLittle ? note.readFloatLE(entry + 8) : note.readFloatBE(entry + 8);
      return null;
    }
    return null;
  };
  const maker33 = rational(0x0021);
  const maker48 = rational(0x0030);
  if (maker33 === null || maker48 === null) return null;
  return appleGainMapHeadroom(maker33, maker48);
}

/** Apple gain-map keys newer iPhones write into XMP directly. */
export function parseAppleGainMapXmp(xmp: string): { headroom: number | null; version: boolean } {
  const match = /HDRGainMapHeadroom\s*=\s*"([^"]*)"/.exec(xmp);
  const headroom = match ? Number(match[1]) : null;
  return {
    headroom: headroom !== null && Number.isFinite(headroom) && headroom >= 1 ? headroom : null,
    version: xmp.includes('HDRGainMapVersion'),
  };
}

/** CIE xy chromaticities: red, green, blue primaries and white point. */
export type Chromaticities = [number, number, number, number, number, number, number, number];

/** sRGB / Rec.709 primaries with D65 white — the EXR default. */
export const SRGB_CHROMATICITIES: Chromaticities = [
  0.64, 0.33, 0.3, 0.6, 0.15, 0.06, 0.3127, 0.329,
];

/**
 * The `chromaticities` attribute of an OpenEXR header (8 floats:
 * R, G, B, white xy). Null when the attribute is absent (the format
 * default is Rec.709/D65); throws when present but malformed.
 */
export function parseExrChromaticities(bytes: Uint8Array): Chromaticities | null {
  const view = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.length < 8 || view.readUInt32LE(0) !== 20000630) return null;
  let at = 8;
  const readName = (): string | null => {
    const end = view.indexOf(0, at);
    if (end < 0 || end - at > 255) return null;
    const name = view.toString('ascii', at, end);
    at = end + 1;
    return name;
  };
  for (let attributes = 0; attributes < 512; attributes++) {
    const name = readName();
    if (name === null) throw new Error('EXR header is truncated before its attribute list ends.');
    if (name === '') return null;
    const type = readName();
    if (type === null || at + 4 > view.length)
      throw new Error(`EXR header attribute ${name} is truncated.`);
    const size = view.readInt32LE(at);
    at += 4;
    if (size < 0 || at + size > view.length)
      throw new Error(`EXR header attribute ${name} declares ${size} bytes outside the file.`);
    if (name === 'chromaticities') {
      if (type !== 'chromaticities' || size !== 32)
        throw new Error(`EXR chromaticities attribute is ${type}/${size} bytes, not 8 floats.`);
      const values = Array.from({ length: 8 }, (_, i) => view.readFloatLE(at + i * 4));
      if (values.some((value) => !Number.isFinite(value)))
        throw new Error('EXR chromaticities contain a non-finite coordinate.');
      return values as Chromaticities;
    }
    at += size;
  }
  throw new Error('EXR header attribute list does not terminate.');
}

type Matrix3 = [number, number, number, number, number, number, number, number, number];

function rgbToXyzMatrix(chrom: Chromaticities): Matrix3 {
  const primaries: [number, number][] = [
    [chrom[0], chrom[1]],
    [chrom[2], chrom[3]],
    [chrom[4], chrom[5]],
  ];
  const white: [number, number] = [chrom[6], chrom[7]];
  const columns = primaries.map(([x, y]) => {
    if (y === 0) throw new Error('chromaticity primary has y = 0.');
    return [x / y, 1, (1 - x - y) / y] as const;
  });
  if (white[1] === 0) throw new Error('chromaticity white point has y = 0.');
  const whiteXyz = [white[0] / white[1], 1, (1 - white[0] - white[1]) / white[1]];
  // Solve columns * scales = whiteXyz (Cramer) for the primary scales.
  const [a, b, c] = columns as unknown as [number[], number[], number[]];
  const det =
    a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) -
    b[0]! * (a[1]! * c[2]! - a[2]! * c[1]!) +
    c[0]! * (a[1]! * b[2]! - a[2]! * b[1]!);
  if (!Number.isFinite(det) || det === 0)
    throw new Error('chromaticities do not form an invertible RGB space.');
  const replace = (column: number): number => {
    const m = [a, b, c].map((col, i) => (i === column ? whiteXyz : col));
    return (
      m[0]![0]! * (m[1]![1]! * m[2]![2]! - m[1]![2]! * m[2]![1]!) -
      m[1]![0]! * (m[0]![1]! * m[2]![2]! - m[0]![2]! * m[2]![1]!) +
      m[2]![0]! * (m[0]![1]! * m[1]![2]! - m[0]![2]! * m[1]![1]!)
    );
  };
  const scales = [replace(0) / det, replace(1) / det, replace(2) / det];
  return [
    a[0]! * scales[0]!,
    b[0]! * scales[1]!,
    c[0]! * scales[2]!,
    a[1]! * scales[0]!,
    b[1]! * scales[1]!,
    c[1]! * scales[2]!,
    a[2]! * scales[0]!,
    b[2]! * scales[1]!,
    c[2]! * scales[2]!,
  ];
}

function invertMatrix3(m: Matrix3): Matrix3 {
  const det =
    m[0] * (m[4] * m[8] - m[5] * m[7]) -
    m[1] * (m[3] * m[8] - m[5] * m[6]) +
    m[2] * (m[3] * m[7] - m[4] * m[6]);
  if (!Number.isFinite(det) || det === 0)
    throw new Error('chromaticities do not form an invertible RGB space.');
  return [
    (m[4] * m[8] - m[5] * m[7]) / det,
    (m[2] * m[7] - m[1] * m[8]) / det,
    (m[1] * m[5] - m[2] * m[4]) / det,
    (m[5] * m[6] - m[3] * m[8]) / det,
    (m[0] * m[8] - m[2] * m[6]) / det,
    (m[2] * m[3] - m[0] * m[5]) / det,
    (m[3] * m[7] - m[4] * m[6]) / det,
    (m[1] * m[6] - m[0] * m[7]) / det,
    (m[0] * m[4] - m[1] * m[3]) / det,
  ];
}

function multiplyMatrix3(a: Matrix3, b: Matrix3): Matrix3 {
  const out = new Array<number>(9).fill(0);
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 3; col++)
      for (let k = 0; k < 3; k++) out[row * 3 + col]! += a[row * 3 + k]! * b[k * 3 + col]!;
  return out as Matrix3;
}

/**
 * Linear RGB conversion matrix from the given primaries/white to
 * linear sRGB (D65), Bradford-adapted when the whites differ, so a
 * source white (1,1,1) lands on sRGB white instead of tinting.
 */
export function chromaticitiesToSrgbMatrix(chrom: Chromaticities): Matrix3 {
  const source = rgbToXyzMatrix(chrom);
  const targetInverse = invertMatrix3(rgbToXyzMatrix(SRGB_CHROMATICITIES));
  const whiteDistance = Math.hypot(
    chrom[6] - SRGB_CHROMATICITIES[6],
    chrom[7] - SRGB_CHROMATICITIES[7],
  );
  if (whiteDistance < 1e-6) return multiplyMatrix3(targetInverse, source);
  const bradford: Matrix3 = [
    0.8951, 0.2664, -0.1614, -0.7502, 1.7135, 0.0367, 0.0389, -0.0685, 1.0296,
  ];
  const apply = (m: Matrix3, v: number[]): number[] => [
    m[0] * v[0]! + m[1] * v[1]! + m[2] * v[2]!,
    m[3] * v[0]! + m[4] * v[1]! + m[5] * v[2]!,
    m[6] * v[0]! + m[7] * v[1]! + m[8] * v[2]!,
  ];
  const xyzOf = (x: number, y: number) => [x / y, 1, (1 - x - y) / y];
  const coneSource = apply(bradford, xyzOf(chrom[6], chrom[7]));
  const coneTarget = apply(bradford, xyzOf(SRGB_CHROMATICITIES[6], SRGB_CHROMATICITIES[7]));
  const scale: Matrix3 = [
    coneTarget[0]! / coneSource[0]!,
    0,
    0,
    0,
    coneTarget[1]! / coneSource[1]!,
    0,
    0,
    0,
    coneTarget[2]! / coneSource[2]!,
  ];
  const adaptation = multiplyMatrix3(invertMatrix3(bradford), multiplyMatrix3(scale, bradford));
  return multiplyMatrix3(targetInverse, multiplyMatrix3(adaptation, source));
}

/** Convert linear RGBA float pixels from source primaries to sRGB in place. */
export function convertPrimariesToSrgb(rgba: Float32Array, chrom: Chromaticities): void {
  const identity = chrom.every((value, i) => Math.abs(value - SRGB_CHROMATICITIES[i]!) < 1e-6);
  if (identity) return;
  const m = chromaticitiesToSrgbMatrix(chrom);
  for (let at = 0; at + 3 < rgba.length; at += 4) {
    const r = rgba[at] ?? 0;
    const g = rgba[at + 1] ?? 0;
    const b = rgba[at + 2] ?? 0;
    rgba[at] = m[0] * r + m[1] * g + m[2] * b;
    rgba[at + 1] = m[3] * r + m[4] * g + m[5] * b;
    rgba[at + 2] = m[6] * r + m[7] * g + m[8] * b;
  }
}

/** IEEE 754 binary16 bits to a number (exact). */
export function halfToFloat(half: number): number {
  const sign = half & 0x8000 ? -1 : 1;
  const exponent = (half >> 10) & 0x1f;
  const fraction = half & 0x3ff;
  if (exponent === 0) return sign * fraction * 2 ** -24;
  if (exponent === 31) return fraction ? Number.NaN : sign * Number.POSITIVE_INFINITY;
  return sign * (1 + fraction / 1024) * 2 ** (exponent - 15);
}

/**
 * Linear RGBA float pixels of an uncompressed IEEE-float TIFF —
 * 32-bit float or 16-bit half, gray / gray+alpha / RGB / RGBA,
 * chunky or planar, one or many strips, either byte order, classic
 * or BigTIFF. Values outside 0..1 survive untouched. Null when the
 * bytes are not such a TIFF (compressed/tiled float TIFFs are the
 * caller's named refusal, never a clamped 8-bit guess).
 */
export function floatTiffPixels(bytes: Uint8Array): {
  width: number;
  height: number;
  rgba: Float32Array;
} | null {
  const info = floatTiffInfo(bytes);
  if (!info || info.sampleFormat !== 3 || info.compression !== 1) return null;
  if (info.bitsPerSample !== 32 && info.bitsPerSample !== 16) return null;
  const spp = info.samplesPerPixel;
  if (spp < 1 || spp > 4) return null;
  if (info.planarConfiguration !== 1 && info.planarConfiguration !== 2) return null;
  const { width, height } = info;
  if (width * height > 512 * 1024 * 1024) return null;
  const view = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const sampleBytes = info.bitsPerSample / 8;
  const rowsPerStrip = Math.max(1, Math.min(info.rowsPerStrip || height, height));
  const stripsPerPlane = Math.ceil(height / rowsPerStrip);
  const planes = info.planarConfiguration === 2 ? spp : 1;
  if (info.stripOffsets.length < stripsPerPlane * planes) return null;
  const readSample = (at: number): number => {
    if (info.bitsPerSample === 16)
      return halfToFloat(info.littleEndian ? view.readUInt16LE(at) : view.readUInt16BE(at));
    return info.littleEndian ? view.readFloatLE(at) : view.readFloatBE(at);
  };
  const rgba = new Float32Array(width * height * 4);
  for (let plane = 0; plane < planes; plane++) {
    for (let strip = 0; strip < stripsPerPlane; strip++) {
      const stripIndex = plane * stripsPerPlane + strip;
      const offset = info.stripOffsets[stripIndex] ?? 0;
      const byteCount = info.stripByteCountList[stripIndex] ?? 0;
      const firstRow = strip * rowsPerStrip;
      const rows = Math.min(rowsPerStrip, height - firstRow);
      const samplesPerRow = width * (info.planarConfiguration === 2 ? 1 : spp);
      if (offset + rows * samplesPerRow * sampleBytes > view.length) return null;
      if (byteCount < rows * samplesPerRow * sampleBytes) return null;
      for (let row = 0; row < rows; row++) {
        for (let x = 0; x < width; x++) {
          const pixel = (firstRow + row) * width + x;
          if (info.planarConfiguration === 2) {
            const value = readSample(offset + (row * width + x) * sampleBytes);
            if (spp === 1) {
              rgba[pixel * 4] = value;
              rgba[pixel * 4 + 1] = value;
              rgba[pixel * 4 + 2] = value;
              rgba[pixel * 4 + 3] = 1;
            } else if (spp === 2) {
              if (plane === 0) {
                rgba[pixel * 4] = value;
                rgba[pixel * 4 + 1] = value;
                rgba[pixel * 4 + 2] = value;
              } else rgba[pixel * 4 + 3] = value;
            } else rgba[pixel * 4 + plane] = value;
            if (spp === 3) rgba[pixel * 4 + 3] = 1;
          } else {
            const at = offset + (row * width + x) * spp * sampleBytes;
            const first = readSample(at);
            rgba[pixel * 4] = first;
            rgba[pixel * 4 + 1] = spp >= 3 ? readSample(at + sampleBytes) : first;
            rgba[pixel * 4 + 2] = spp >= 3 ? readSample(at + 2 * sampleBytes) : first;
            rgba[pixel * 4 + 3] =
              spp === 2
                ? readSample(at + sampleBytes)
                : spp === 4
                  ? readSample(at + 3 * sampleBytes)
                  : 1;
          }
        }
      }
    }
  }
  return { width, height, rgba };
}

/**
 * Render linear float pixels into a canvas-sized float layer:
 * bilinear resample into the placed rect (rotation about the rect
 * centre, transparent outside). Sharp resampling clamps float values
 * to the 0..255 scale, so the float master is resampled here, where
 * values outside 0..1 survive.
 */
export function renderFloatPlaced(
  source: { width: number; height: number; rgba: Float32Array },
  canvas: { width: number; height: number },
  rect: { x: number; y: number; width: number; height: number; rotation: number },
): Float32Array {
  const out = new Float32Array(canvas.width * canvas.height * 4);
  const angle = (-rect.rotation * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const centreX = rect.x + rect.width / 2;
  const centreY = rect.y + rect.height / 2;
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
      const x = Math.min(source.width - 1, Math.max(0, x0 + dx));
      const y = Math.min(source.height - 1, Math.max(0, y0 + dy));
      total += (source.rgba[(y * source.width + x) * 4 + channel] ?? 0) * weight;
    }
    return total;
  };
  for (let y = 0; y < canvas.height; y++)
    for (let x = 0; x < canvas.width; x++) {
      const dx = x + 0.5 - centreX;
      const dy = y + 0.5 - centreY;
      const localX = dx * cos - dy * sin + rect.width / 2;
      const localY = dx * sin + dy * cos + rect.height / 2;
      if (localX < 0 || localY < 0 || localX >= rect.width || localY >= rect.height) continue;
      const u = (localX / rect.width) * source.width - 0.5;
      const v = (localY / rect.height) * source.height - 0.5;
      const at = (y * canvas.width + x) * 4;
      for (let channel = 0; channel < 4; channel++) out[at + channel] = sample(u, v, channel);
    }
  return out;
}
