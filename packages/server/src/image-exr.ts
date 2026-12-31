/**
 * OpenEXR write/read (PLAN 27).
 *
 * EXR: scanline files, arbitrary named channels (each half, float or
 * uint, with x/y sampling), compression none/RLE/ZIPS/ZIP — the
 * compressions a pure writer can close exactly. Reading covers the
 * same set fail-closed; tiled/deep files and PIZ/B44/DWA compression
 * throw a named error so the import path can fall back to the ffmpeg
 * decoder, which covers those. Colour channels are associated
 * (premultiplied by alpha) per the OpenEXR specification: the RGBA
 * writer premultiplies, the RGBA reader unpremultiplies, so the
 * document's straight-alpha float master round-trips. Chromaticities
 * are written (linear sRGB by default) and read back converted to
 * linear sRGB, Bradford-adapted when the white point differs.

 */
import { deflateSync, inflateSync } from 'node:zlib';
import {
  type Chromaticities,
  convertPrimariesToSrgb,
  halfToFloat,
  SRGB_CHROMATICITIES,
} from './image-hdr';

export { halfToFloat };

/* ---------------- half float ---------------- */

const floatView = new DataView(new ArrayBuffer(4));

/** IEEE 754 binary16 bits for a number, round-to-nearest-even. */
export function floatToHalf(value: number): number {
  floatView.setFloat32(0, value);
  const bits = floatView.getUint32(0);
  const sign = (bits >> 16) & 0x8000;
  const exponent = ((bits >> 23) & 0xff) - 112;
  const fraction = bits & 0x7fffff;
  if (exponent >= 32) {
    // Overflow / infinity / NaN: NaN keeps a non-zero payload.
    return sign | 0x7c00 | (fraction ? 0x200 : 0);
  }
  if (exponent <= 0) {
    if (exponent < -10) return sign;
    const mantissa = fraction | 0x800000;
    const shift = 14 - exponent;
    let half = mantissa >> shift;
    const rest = mantissa & ((1 << shift) - 1);
    const halfway = 1 << (shift - 1);
    if (rest > halfway || (rest === halfway && (half & 1) === 1)) half++;
    return sign | half;
  }
  let half = sign | (exponent << 10) | (fraction >> 13);
  const rest = fraction & 0x1fff;
  if (rest > 0x1000 || (rest === 0x1000 && (half & 1) === 1)) half++;
  return half;
}

/* ---------------- OpenEXR ---------------- */

export type ExrPixelType = 'uint' | 'half' | 'float';
export type ExrCompression = 'none' | 'rle' | 'zips' | 'zip';

const PIXEL_TYPE_ID: Record<ExrPixelType, number> = { uint: 0, half: 1, float: 2 };
const PIXEL_TYPE_NAME: ExrPixelType[] = ['uint', 'half', 'float'];
const PIXEL_BYTES: Record<ExrPixelType, number> = { uint: 4, half: 2, float: 4 };
const COMPRESSION_ID: Record<ExrCompression, number> = { none: 0, rle: 1, zips: 2, zip: 3 };
const COMPRESSION_NAME: Record<number, string> = {
  0: 'none',
  1: 'rle',
  2: 'zips',
  3: 'zip',
  4: 'piz',
  5: 'pxr24',
  6: 'b44',
  7: 'b44a',
  8: 'dwaa',
  9: 'dwab',
};
const LINES_PER_CHUNK: Record<ExrCompression, number> = { none: 1, rle: 1, zips: 1, zip: 16 };

export interface ExrChannel {
  name: string;
  pixelType: ExrPixelType;
  /** Samples at this channel's sampling grid, row-major. */
  data: Float32Array;
  xSampling?: number | undefined;
  ySampling?: number | undefined;
  /** Perceptually linear (pLinear) flag; colour channels set it. */
  pLinear?: boolean | undefined;
}

export interface ExrWriteOptions {
  compression?: ExrCompression | undefined;
  chromaticities?: Chromaticities | undefined;
}

export interface ExrWindow {
  xmin: number;
  ymin: number;
  xmax: number;
  ymax: number;
}

export interface ExrImage {
  /** Display-window size: the document canvas the data window lands on. */
  width: number;
  height: number;
  dataWindow: ExrWindow;
  displayWindow: ExrWindow;
  compression: string;
  channels: ExrChannel[];
  chromaticities: Chromaticities | null;
  /** Straight-alpha linear sRGB RGBA, unpremultiplied on read. */
  rgba: Float32Array;
}

/** Samples along one axis of a data window at the given sampling. */
function sampledCount(min: number, max: number, sampling: number): number {
  const first = Math.ceil(min / sampling) * sampling;
  return first > max ? 0 : Math.floor((max - first) / sampling) + 1;
}

function reorderPredict(raw: Buffer): Buffer {
  const half = Math.ceil(raw.length / 2);
  // Evens first, then odds; the predictor runs over the split result.
  const split = Buffer.alloc(raw.length);
  for (let i = 0; i < half; i++) split[i] = raw[i * 2] ?? 0;
  for (let i = half; i < raw.length; i++) split[i] = raw[(i - half) * 2 + 1] ?? 0;
  for (let i = split.length - 1; i > 0; i--)
    split[i] = ((split[i] ?? 0) - (split[i - 1] ?? 0) + 128) & 0xff;
  return split;
}

function unreorderPredict(data: Buffer): Buffer {
  const split = Buffer.from(data);
  for (let i = 1; i < split.length; i++)
    split[i] = ((split[i - 1] ?? 0) + (split[i] ?? 0) - 128) & 0xff;
  const half = Math.ceil(split.length / 2);
  const out = Buffer.alloc(split.length);
  for (let i = 0; i < half; i++) out[i * 2] = split[i] ?? 0;
  for (let i = half; i < split.length; i++) out[(i - half) * 2 + 1] = split[i] ?? 0;
  return out;
}

/** OpenEXR RLE: signed count; negative = literal run, else repeat. */
function rleCompress(data: Buffer): Buffer {
  const out: number[] = [];
  let at = 0;
  while (at < data.length) {
    let run = 1;
    while (at + run < data.length && data[at + run] === data[at] && run < 128) run++;
    if (run >= 3) {
      out.push(run - 1, data[at] ?? 0);
      at += run;
      continue;
    }
    const start = at;
    at += run;
    while (at < data.length && at - start < 128) {
      let next = 1;
      while (at + next < data.length && data[at + next] === data[at] && next < 3) next++;
      if (next >= 3) break;
      at += Math.min(next, 128 - (at - start));
    }
    out.push(-(at - start), ...data.subarray(start, at));
  }
  return Buffer.from(out);
}

function rleDecompress(data: Buffer, expected: number): Buffer {
  const out = Buffer.alloc(expected);
  let read = 0;
  let written = 0;
  while (read < data.length) {
    const count = data.readInt8(read++);
    if (count < 0) {
      const length = -count;
      if (read + length > data.length || written + length > expected)
        throw new Error('EXR RLE chunk overruns its scanline data.');
      data.copy(out, written, read, read + length);
      read += length;
      written += length;
    } else {
      const length = count + 1;
      if (read >= data.length || written + length > expected)
        throw new Error('EXR RLE chunk overruns its scanline data.');
      out.fill(data[read++] ?? 0, written, written + length);
      written += length;
    }
  }
  if (written !== expected)
    throw new Error(`EXR RLE chunk decoded ${written} bytes, expected ${expected}.`);
  return out;
}

function compressChunk(raw: Buffer, compression: ExrCompression): Buffer {
  if (compression === 'none') return raw;
  const transformed = reorderPredict(raw);
  const packed =
    compression === 'rle' ? rleCompress(transformed) : deflateSync(transformed, { level: 9 });
  // A chunk that does not shrink is stored raw; readers tell by size.
  return packed.length < raw.length ? packed : raw;
}

function decompressChunk(data: Buffer, rawLength: number, compression: ExrCompression): Buffer {
  if (compression === 'none' || data.length === rawLength) {
    if (data.length !== rawLength)
      throw new Error(`EXR chunk holds ${data.length} bytes, expected ${rawLength}.`);
    return data;
  }
  const transformed =
    compression === 'rle'
      ? rleDecompress(data, rawLength)
      : inflateSync(data, { maxOutputLength: rawLength });
  if (transformed.length !== rawLength)
    throw new Error(`EXR chunk decoded ${transformed.length} bytes, expected ${rawLength}.`);
  return unreorderPredict(transformed);
}

function attribute(name: string, type: string, value: Buffer): Buffer {
  const head = Buffer.alloc(name.length + type.length + 6);
  head.write(name, 0, 'ascii');
  head.write(type, name.length + 1, 'ascii');
  head.writeInt32LE(value.length, name.length + type.length + 2);
  return Buffer.concat([head, value]);
}

function box2i(width: number, height: number): Buffer {
  const out = Buffer.alloc(16);
  out.writeInt32LE(0, 0);
  out.writeInt32LE(0, 4);
  out.writeInt32LE(width - 1, 8);
  out.writeInt32LE(height - 1, 12);
  return out;
}

/**
 * Encode scanline OpenEXR from named channels. Channel names sort
 * alphabetically in the file (the format requires it); each channel's
 * data length must match its sampling grid over the image.
 */
export function encodeExr(
  width: number,
  height: number,
  channels: ExrChannel[],
  options: ExrWriteOptions = {},
): Buffer {
  if (width < 1 || height < 1) throw new Error(`EXR needs positive size, got ${width}x${height}.`);
  if (channels.length === 0) throw new Error('EXR needs at least one channel.');
  const compression = options.compression ?? 'zip';
  const sorted = [...channels].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const seen = new Set<string>();
  for (const channel of sorted) {
    if (!channel.name || channel.name.length > 255 || /[^\x20-\x7e]/.test(channel.name))
      throw new Error(`EXR channel name ${JSON.stringify(channel.name)} is not printable ASCII.`);
    if (seen.has(channel.name)) throw new Error(`EXR channel ${channel.name} appears twice.`);
    seen.add(channel.name);
    const xSampling = channel.xSampling ?? 1;
    const ySampling = channel.ySampling ?? 1;
    if (xSampling < 1 || ySampling < 1)
      throw new Error(`EXR channel ${channel.name} sampling must be at least 1.`);
    const expected = sampledCount(0, width - 1, xSampling) * sampledCount(0, height - 1, ySampling);
    if (channel.data.length !== expected)
      throw new Error(
        `EXR channel ${channel.name} holds ${channel.data.length} samples, ` +
          `expected ${expected} for ${width}x${height} at sampling ${xSampling}x${ySampling}.`,
      );
  }
  const chlist = Buffer.concat([
    ...sorted.map((channel) => {
      const entry = Buffer.alloc(channel.name.length + 17);
      entry.write(channel.name, 0, 'ascii');
      let at = channel.name.length + 1;
      entry.writeInt32LE(PIXEL_TYPE_ID[channel.pixelType], at);
      at += 4;
      entry[at] = channel.pLinear ? 1 : 0;
      at += 4;
      entry.writeInt32LE(channel.xSampling ?? 1, at);
      entry.writeInt32LE(channel.ySampling ?? 1, at + 4);
      return entry;
    }),
    Buffer.alloc(1),
  ]);
  const chromaticities = Buffer.alloc(32);
  (options.chromaticities ?? SRGB_CHROMATICITIES).forEach((value, i) => {
    chromaticities.writeFloatLE(value, i * 4);
  });
  const header = Buffer.concat([
    Buffer.from([0x76, 0x2f, 0x31, 0x01, 2, 0, 0, 0]),
    attribute('channels', 'chlist', chlist),
    attribute('chromaticities', 'chromaticities', chromaticities),
    attribute('compression', 'compression', Buffer.from([COMPRESSION_ID[compression]])),
    attribute('dataWindow', 'box2i', box2i(width, height)),
    attribute('displayWindow', 'box2i', box2i(width, height)),
    attribute('lineOrder', 'lineOrder', Buffer.from([0])),
    attribute('pixelAspectRatio', 'float', floatBytes(1)),
    attribute('screenWindowCenter', 'v2f', Buffer.alloc(8)),
    attribute('screenWindowWidth', 'float', floatBytes(1)),
    Buffer.alloc(1),
  ]);

  const linesPerChunk = LINES_PER_CHUNK[compression];
  const chunkCount = Math.ceil(height / linesPerChunk);
  const chunks: Buffer[] = [];
  for (let firstY = 0; firstY < height; firstY += linesPerChunk) {
    const rows: Buffer[] = [];
    for (let y = firstY; y < Math.min(height, firstY + linesPerChunk); y++) {
      for (const channel of sorted) {
        const ySampling = channel.ySampling ?? 1;
        if (y % ySampling !== 0) continue;
        const rowWidth = sampledCount(0, width - 1, channel.xSampling ?? 1);
        const rowIndex = Math.floor(y / ySampling) * rowWidth;
        const row = Buffer.alloc(rowWidth * PIXEL_BYTES[channel.pixelType]);
        for (let x = 0; x < rowWidth; x++) {
          const value = channel.data[rowIndex + x] ?? 0;
          if (channel.pixelType === 'half') row.writeUInt16LE(floatToHalf(value), x * 2);
          else if (channel.pixelType === 'float') row.writeFloatLE(value, x * 4);
          else row.writeUInt32LE(Math.max(0, Math.min(0xffffffff, Math.round(value))), x * 4);
        }
        rows.push(row);
      }
    }
    const packed = compressChunk(Buffer.concat(rows), compression);
    const chunkHead = Buffer.alloc(8);
    chunkHead.writeInt32LE(firstY, 0);
    chunkHead.writeUInt32LE(packed.length, 4);
    chunks.push(Buffer.concat([chunkHead, packed]));
  }
  const table = Buffer.alloc(chunkCount * 8);
  let offset = header.length + table.length;
  chunks.forEach((chunk, i) => {
    table.writeBigUInt64LE(BigInt(offset), i * 8);
    offset += chunk.length;
  });
  return Buffer.concat([header, table, ...chunks]);
}

function floatBytes(value: number): Buffer {
  const out = Buffer.alloc(4);
  out.writeFloatLE(value, 0);
  return out;
}

/** Encode straight-alpha linear RGBA as EXR (premultiplied in file). */
export function encodeExrRgba(
  width: number,
  height: number,
  rgba: Float32Array,
  options: ExrWriteOptions & {
    pixelType?: 'half' | 'float' | undefined;
    includeAlpha?: boolean | undefined;
  } = {},
): Buffer {
  if (rgba.length !== width * height * 4)
    throw new Error(`EXR RGBA needs width*height*4 samples, got ${rgba.length}.`);
  const pixelType = options.pixelType ?? 'half';
  const planes: Record<'R' | 'G' | 'B' | 'A', Float32Array> = {
    R: new Float32Array(width * height),
    G: new Float32Array(width * height),
    B: new Float32Array(width * height),
    A: new Float32Array(width * height),
  };
  for (let pixel = 0; pixel < width * height; pixel++) {
    const alpha = rgba[pixel * 4 + 3] ?? 1;
    planes.R[pixel]! = (rgba[pixel * 4] ?? 0) * alpha;
    planes.G[pixel]! = (rgba[pixel * 4 + 1] ?? 0) * alpha;
    planes.B[pixel]! = (rgba[pixel * 4 + 2] ?? 0) * alpha;
    planes.A[pixel]! = alpha;
  }
  const names = options.includeAlpha === false ? ['B', 'G', 'R'] : ['A', 'B', 'G', 'R'];
  return encodeExr(
    width,
    height,
    names.map((name) => ({
      name,
      pixelType,
      data: planes[name as 'R' | 'G' | 'B' | 'A'],
      pLinear: name !== 'A',
    })),
    options,
  );
}

interface ExrHeader {
  attributes: Map<string, { type: string; value: Buffer }>;
  dataStart: number;
}

function parseExrHeader(view: Buffer): ExrHeader {
  if (view.length < 8 || view.readUInt32LE(0) !== 20000630)
    throw new Error('Not an OpenEXR file (bad magic number).');
  const version = view[4] ?? 0;
  const flags = view[5] ?? 0;
  if (version !== 2) throw new Error(`OpenEXR version ${version} is not supported.`);
  if (flags & 0x02) throw new Error('Tiled OpenEXR is not read by the built-in codec.');
  if (flags & 0x08) throw new Error('Deep OpenEXR is not read by the built-in codec.');
  if (flags & 0x04) throw new Error('Multi-part OpenEXR is not read by the built-in codec.');
  const attributes = new Map<string, { type: string; value: Buffer }>();
  let at = 8;
  const readName = (): string => {
    const end = view.indexOf(0, at);
    if (end < 0 || end - at > 255) throw new Error('EXR header is truncated.');
    const name = view.toString('ascii', at, end);
    at = end + 1;
    return name;
  };
  for (let count = 0; count < 512; count++) {
    const name = readName();
    if (name === '') return { attributes, dataStart: at };
    const type = readName();
    if (at + 4 > view.length) throw new Error(`EXR header attribute ${name} is truncated.`);
    const size = view.readInt32LE(at);
    at += 4;
    if (size < 0 || at + size > view.length)
      throw new Error(`EXR header attribute ${name} declares ${size} bytes outside the file.`);
    attributes.set(name, { type, value: view.subarray(at, at + size) });
    at += size;
  }
  throw new Error('EXR header attribute list does not terminate.');
}

function parseChlist(value: Buffer): Array<Omit<ExrChannel, 'data'>> {
  const channels: Array<Omit<ExrChannel, 'data'>> = [];
  let at = 0;
  for (;;) {
    const end = value.indexOf(0, at);
    if (end < 0) throw new Error('EXR channel list is truncated.');
    const name = value.toString('ascii', at, end);
    at = end + 1;
    if (name === '') return channels;
    if (at + 16 > value.length) throw new Error(`EXR channel ${name} entry is truncated.`);
    const pixelType = PIXEL_TYPE_NAME[value.readInt32LE(at)];
    if (!pixelType) throw new Error(`EXR channel ${name} has unknown pixel type.`);
    channels.push({
      name,
      pixelType,
      pLinear: value[at + 4] !== 0,
      xSampling: value.readInt32LE(at + 8),
      ySampling: value.readInt32LE(at + 12),
    });
    at += 16;
  }
}

/**
 * Decode scanline OpenEXR (none/RLE/ZIPS/ZIP, half/float/uint, any
 * channels and sampling). Throws naming the unsupported feature so
 * callers can fall back to an external decoder for the rest.
 */
export function decodeExr(bytes: Uint8Array): ExrImage {
  const view = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const { attributes, dataStart } = parseExrHeader(view);
  const required = (name: string): Buffer => {
    const entry = attributes.get(name);
    if (!entry) throw new Error(`EXR header has no ${name} attribute.`);
    return entry.value;
  };
  const window = required('dataWindow');
  if (window.length !== 16) throw new Error('EXR dataWindow is not a box2i.');
  const xmin = window.readInt32LE(0);
  const ymin = window.readInt32LE(4);
  const xmax = window.readInt32LE(8);
  const ymax = window.readInt32LE(12);
  const width = xmax - xmin + 1;
  const height = ymax - ymin + 1;
  if (width < 1 || height < 1 || width * height > 512 * 1024 * 1024)
    throw new Error(`EXR data window ${width}x${height} is not a readable image size.`);
  // The display window is the canvas: renderers crop/pad the data
  // window onto it, so a data window offset from (0,0) or larger
  // than the display must not silently become the document size.
  const displayEntry = attributes.get('displayWindow');
  let displayWindow: ExrWindow = { xmin, ymin, xmax, ymax };
  if (displayEntry) {
    if (displayEntry.value.length !== 16) throw new Error('EXR displayWindow is not a box2i.');
    displayWindow = {
      xmin: displayEntry.value.readInt32LE(0),
      ymin: displayEntry.value.readInt32LE(4),
      xmax: displayEntry.value.readInt32LE(8),
      ymax: displayEntry.value.readInt32LE(12),
    };
    const dw = displayWindow.xmax - displayWindow.xmin + 1;
    const dh = displayWindow.ymax - displayWindow.ymin + 1;
    if (dw < 1 || dh < 1 || dw * dh > 512 * 1024 * 1024)
      throw new Error(`EXR display window ${dw}x${dh} is not a readable image size.`);
  }
  const compressionId = required('compression')[0] ?? 0;
  const compression = COMPRESSION_NAME[compressionId] ?? `unknown (${compressionId})`;
  if (compressionId > 3)
    throw new Error(`EXR ${compression} compression is not read by the built-in codec.`);
  const codec = compression as ExrCompression;
  const lineOrder = attributes.get('lineOrder')?.value[0] ?? 0;
  if (lineOrder > 1) throw new Error('EXR random-Y line order is not read by the built-in codec.');
  const specs = parseChlist(required('channels'));
  if (specs.length === 0) throw new Error('EXR file declares no channels.');
  const channels: ExrChannel[] = specs.map((spec) => {
    const xSampling = spec.xSampling ?? 1;
    const ySampling = spec.ySampling ?? 1;
    if (xSampling < 1 || ySampling < 1)
      throw new Error(`EXR channel ${spec.name} sampling must be at least 1.`);
    return {
      ...spec,
      data: new Float32Array(
        sampledCount(xmin, xmax, xSampling) * sampledCount(ymin, ymax, ySampling),
      ),
    };
  });
  const linesPerChunk = LINES_PER_CHUNK[codec];
  const chunkCount = Math.ceil(height / linesPerChunk);
  if (dataStart + chunkCount * 8 > view.length)
    throw new Error('EXR chunk offset table is truncated.');
  for (let chunk = 0; chunk < chunkCount; chunk++) {
    const offset = Number(view.readBigUInt64LE(dataStart + chunk * 8));
    if (offset + 8 > view.length) throw new Error(`EXR chunk ${chunk} offset is outside the file.`);
    const y = view.readInt32LE(offset);
    const size = view.readUInt32LE(offset + 4);
    if (offset + 8 + size > view.length) throw new Error(`EXR chunk ${chunk} is truncated.`);
    const firstRow = lineOrder === 1 ? ymax - chunk * linesPerChunk : ymin + chunk * linesPerChunk;
    const rowsInChunk = Math.min(linesPerChunk, height - chunk * linesPerChunk);
    const expectedY = lineOrder === 1 ? firstRow - rowsInChunk + 1 : firstRow;
    if (y !== expectedY)
      throw new Error(`EXR chunk ${chunk} starts at y=${y}, expected y=${expectedY}.`);
    let rawLength = 0;
    for (let row = 0; row < rowsInChunk; row++) {
      const scanY = expectedY + row;
      for (const channel of channels)
        if (scanY % (channel.ySampling ?? 1) === 0)
          rawLength +=
            sampledCount(xmin, xmax, channel.xSampling ?? 1) * PIXEL_BYTES[channel.pixelType];
    }
    const raw = decompressChunk(view.subarray(offset + 8, offset + 8 + size), rawLength, codec);
    let at = 0;
    for (let row = 0; row < rowsInChunk; row++) {
      const scanY = expectedY + row;
      for (const channel of channels) {
        const ySampling = channel.ySampling ?? 1;
        if (scanY % ySampling !== 0) continue;
        const rowWidth = sampledCount(xmin, xmax, channel.xSampling ?? 1);
        const rowIndex = (Math.floor(scanY / ySampling) - Math.ceil(ymin / ySampling)) * rowWidth;
        for (let x = 0; x < rowWidth; x++) {
          channel.data[rowIndex + x] =
            channel.pixelType === 'half'
              ? halfToFloat(raw.readUInt16LE(at + x * 2))
              : channel.pixelType === 'float'
                ? raw.readFloatLE(at + x * 4)
                : raw.readUInt32LE(at + x * 4);
        }
        at += rowWidth * PIXEL_BYTES[channel.pixelType];
      }
    }
  }
  let chromaticities: Chromaticities | null = null;
  const chromEntry = attributes.get('chromaticities');
  if (chromEntry) {
    if (chromEntry.value.length !== 32)
      throw new Error('EXR chromaticities attribute is not 8 floats.');
    chromaticities = Array.from({ length: 8 }, (_, i) =>
      chromEntry.value.readFloatLE(i * 4),
    ) as Chromaticities;
    if (chromaticities.some((value) => !Number.isFinite(value)))
      throw new Error('EXR chromaticities contain a non-finite coordinate.');
  }
  const displayWidth = displayWindow.xmax - displayWindow.xmin + 1;
  const displayHeight = displayWindow.ymax - displayWindow.ymin + 1;
  return {
    width: displayWidth,
    height: displayHeight,
    dataWindow: { xmin, ymin, xmax, ymax },
    displayWindow,
    compression,
    channels,
    chromaticities,
    rgba: exrRgba(channels, width, height, xmin, ymin, chromaticities, displayWindow),
  };
}

/** Upsample one channel to full resolution (nearest sampled pixel). */
function channelAt(
  channel: ExrChannel | undefined,
  width: number,
  height: number,
  xmin: number,
  ymin: number,
): Float32Array | null {
  if (!channel) return null;
  const xSampling = channel.xSampling ?? 1;
  const ySampling = channel.ySampling ?? 1;
  if (xSampling === 1 && ySampling === 1) return channel.data;
  const rowWidth = sampledCount(xmin, xmin + width - 1, xSampling);
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const sampleY = Math.floor((ymin + y) / ySampling) - Math.ceil(ymin / ySampling);
    for (let x = 0; x < width; x++) {
      const sampleX = Math.floor((xmin + x) / xSampling) - Math.ceil(xmin / xSampling);
      out[y * width + x] = channel.data[sampleY * rowWidth + sampleX] ?? 0;
    }
  }
  return out;
}

function exrRgba(
  channels: ExrChannel[],
  width: number,
  height: number,
  xmin: number,
  ymin: number,
  chromaticities: Chromaticities | null,
  display: ExrWindow,
): Float32Array {
  // One channel layer, consistently: unlayered R/G/B/A wins, else the
  // first layer prefix carrying R (or Y). Mixing `diffuse.R` with
  // `specular.G` would fabricate a colour no pass rendered.
  const prefixes: string[] = [];
  for (const channel of channels) {
    const dot = channel.name.lastIndexOf('.');
    const prefix = dot < 0 ? '' : channel.name.slice(0, dot);
    if (!prefixes.includes(prefix)) prefixes.push(prefix);
  }
  const has = (prefix: string, suffix: string) =>
    channels.some((c) => c.name === (prefix ? `${prefix}.${suffix}` : suffix));
  const prefix =
    prefixes.find(
      (candidate) => candidate === '' && (has(candidate, 'R') || has(candidate, 'Y')),
    ) ?? prefixes.find((candidate) => has(candidate, 'R') || has(candidate, 'Y'));
  if (prefix === undefined) throw new Error('EXR file has no R or Y channel to display.');
  const find = (suffix: string): ExrChannel | undefined =>
    channels.find((c) => c.name === (prefix ? `${prefix}.${suffix}` : suffix)) ??
    (suffix === 'A' ? channels.find((c) => c.name === 'A') : undefined);
  const red = channelAt(find('R'), width, height, xmin, ymin);
  const green = channelAt(find('G'), width, height, xmin, ymin);
  const blue = channelAt(find('B'), width, height, xmin, ymin);
  const gray = channelAt(find('Y'), width, height, xmin, ymin);
  const alpha = channelAt(find('A'), width, height, xmin, ymin);
  const displayWidth = display.xmax - display.xmin + 1;
  const displayHeight = display.ymax - display.ymin + 1;
  const rgba = new Float32Array(displayWidth * displayHeight * 4);
  for (let y = 0; y < height; y++) {
    const displayY = ymin + y - display.ymin;
    if (displayY < 0 || displayY >= displayHeight) continue;
    for (let x = 0; x < width; x++) {
      const displayX = xmin + x - display.xmin;
      if (displayX < 0 || displayX >= displayWidth) continue;
      const pixel = y * width + x;
      const at = (displayY * displayWidth + displayX) * 4;
      const a = alpha ? (alpha[pixel] ?? 1) : 1;
      // Associated alpha: stored colour is premultiplied by alpha.
      // Alpha 0 keeps the stored RGB (invalid premultiplied colour,
      // but discarding it would spend headroom the file carried);
      // alpha outside 0..1 unpremultiplies like any other value.
      const unpremultiply = a !== 0 && a !== 1 ? 1 / a : 1;
      rgba[at] = (red ? (red[pixel] ?? 0) : (gray?.[pixel] ?? 0)) * unpremultiply;
      rgba[at + 1] = (green ? (green[pixel] ?? 0) : (gray?.[pixel] ?? 0)) * unpremultiply;
      rgba[at + 2] = (blue ? (blue[pixel] ?? 0) : (gray?.[pixel] ?? 0)) * unpremultiply;
      rgba[at + 3] = a;
    }
  }
  if (chromaticities) convertPrimariesToSrgb(rgba, chromaticities);
  return rgba;
}
