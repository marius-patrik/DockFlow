import { describe, expect, test } from 'bun:test';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import {
  detectFormat,
  FORMAT_REGISTRY,
} from '@dockflow/plugin-image/functions/image-access-formats';
import { classifyBytes, classifyDrop } from '@dockflow/plugin-image/functions/image-import';
import { createDocument, importImage } from '../../../packages/server/src/image-core';
import { masterPixels } from '../../../packages/server/src/image-depth';
import { importDocumentFormat } from '../../../packages/server/src/image-formats';
import { decodeImportSource, placeIntoDocument } from '../../../packages/server/src/image-import';
import {
  decodeCineon,
  decodeDpx,
  decodeIff,
  decodePcx,
  decodeSgi,
} from '../../../packages/server/src/image-legacy-formats';

const run = promisify(execFile);
const hasFfmpeg = async (): Promise<boolean> => {
  try {
    await run('ffmpeg', ['-version']);
    return true;
  } catch {
    return false;
  }
};

/* ---------------- fixture builders ---------------- */

interface DpxOptions {
  width?: number;
  height?: number;
  descriptor?: number;
  transfer?: number;
  colorimetry?: number;
  bits?: number;
  packing?: number;
  encoding?: number;
  orientation?: number;
  little?: boolean;
  lowCode?: number;
  highCode?: number;
  data: Buffer;
  extraElements?: Array<{
    descriptor: number;
    bits: number;
    transfer?: number;
    data: Buffer;
  }>;
}

function dpxFile(options: DpxOptions): Buffer {
  const little = options.little ?? false;
  const width = options.width ?? 2;
  const height = options.height ?? 1;
  const elements = [
    {
      descriptor: options.descriptor ?? 50,
      bits: options.bits ?? 10,
      transfer: options.transfer ?? 1,
      data: options.data,
    },
    ...(options.extraElements ?? []),
  ];
  const headerSize = 1664;
  const offsets: number[] = [];
  let cursor = headerSize;
  for (const element of elements) {
    offsets.push(cursor);
    cursor += element.data.length;
  }
  const out = Buffer.alloc(cursor);
  out.write(little ? 'XPDS' : 'SDPX', 0, 'ascii');
  const w32 = (at: number, value: number) =>
    little ? out.writeUInt32LE(value, at) : out.writeUInt32BE(value, at);
  const w16 = (at: number, value: number) =>
    little ? out.writeUInt16LE(value, at) : out.writeUInt16BE(value, at);
  w32(4, headerSize);
  out.write('V2.0', 8, 'ascii');
  w32(16, cursor);
  w32(20, 1);
  w32(24, 1664);
  w32(28, 384);
  w16(768, options.orientation ?? 0);
  w16(770, elements.length);
  w32(772, width);
  w32(776, height);
  w32(660, 0xffffffff);
  elements.forEach((element, index) => {
    const at = 780 + index * 72;
    w32(at, 0);
    w32(at + 4, index === 0 && options.lowCode !== undefined ? options.lowCode : 0xffffffff);
    w32(at + 8, 0x7f800000);
    w32(at + 12, index === 0 && options.highCode !== undefined ? options.highCode : 0xffffffff);
    w32(at + 16, 0x7f800000);
    out[at + 20] = element.descriptor;
    out[at + 21] = element.transfer ?? 1;
    out[at + 22] = options.colorimetry ?? 1;
    out[at + 23] = element.bits;
    w16(at + 24, options.packing ?? 1);
    w16(at + 26, options.encoding ?? 0);
    w32(at + 28, offsets[index]!);
    element.data.copy(out, offsets[index]!);
  });
  return out;
}

/** 10-bit filled method A words: R high field, G, B, 2 pad bits. */
function filled10(pixels: Array<[number, number, number]>, little = false): Buffer {
  const out = Buffer.alloc(pixels.length * 4);
  pixels.forEach(([r, g, b], i) => {
    const word = ((r << 22) | (g << 12) | (b << 2)) >>> 0;
    if (little) out.writeUInt32LE(word, i * 4);
    else out.writeUInt32BE(word, i * 4);
  });
  return out;
}

/** Packed LSB-first datum stream into 32-bit words (big-endian). */
function packedDatums(datums: number[], bits: number): Buffer {
  const words: number[] = [];
  let acc = 0;
  let held = 0;
  for (const datum of datums) {
    acc += datum * 2 ** held;
    held += bits;
    while (held >= 32) {
      words.push(acc % 2 ** 32);
      acc = Math.floor(acc / 2 ** 32);
      held -= 32;
    }
  }
  if (held > 0) words.push(acc);
  const out = Buffer.alloc(words.length * 4);
  words.forEach((word, i) => {
    out.writeUInt32BE(word >>> 0, i * 4);
  });
  return out;
}

interface CineonOptions {
  width?: number;
  height?: number;
  designators?: number[];
  bits?: number;
  packing?: number;
  interleave?: number;
  orientation?: number;
  little?: boolean;
  data: Buffer;
}

function cineonFile(options: CineonOptions): Buffer {
  const little = options.little ?? false;
  const designators = options.designators ?? [1, 2, 3];
  const offset = 2048;
  const out = Buffer.alloc(offset + options.data.length);
  out.set(little ? [0xd7, 0x5f, 0x2a, 0x80] : [0x80, 0x2a, 0x5f, 0xd7], 0);
  const w32 = (at: number, value: number) =>
    little ? out.writeUInt32LE(value, at) : out.writeUInt32BE(value, at);
  const wf = (at: number, value: number) =>
    little ? out.writeFloatLE(value, at) : out.writeFloatBE(value, at);
  w32(4, offset);
  w32(8, 1024);
  w32(12, 1024);
  w32(16, 0);
  w32(20, out.length);
  out.write('V4.5', 24, 'ascii');
  out[192] = options.orientation ?? 0;
  out[193] = designators.length;
  designators.forEach((designator, index) => {
    const at = 196 + index * 28;
    out[at] = 0;
    out[at + 1] = designator;
    out[at + 2] = options.bits ?? 10;
    w32(at + 4, options.width ?? 2);
    w32(at + 8, options.height ?? 1);
    wf(at + 12, Number.POSITIVE_INFINITY);
    wf(at + 16, Number.POSITIVE_INFINITY);
    wf(at + 20, Number.POSITIVE_INFINITY);
    wf(at + 24, Number.POSITIVE_INFINITY);
  });
  // Undefined chromaticities (positive infinity pairs).
  for (const at of [420, 428, 436, 444]) {
    wf(at, Number.POSITIVE_INFINITY);
    wf(at + 4, Number.POSITIVE_INFINITY);
  }
  out[680] = options.interleave ?? 0;
  out[681] = options.packing ?? 5;
  options.data.copy(out, offset);
  return out;
}

function pcxFile(options: {
  width: number;
  height: number;
  bitsPerPlane: number;
  planes: number;
  encoding?: number;
  rows: Buffer;
  headerPalette?: Array<[number, number, number]>;
  trailerPalette?: Array<[number, number, number]>;
}): Buffer {
  const header = Buffer.alloc(128);
  header[0] = 0x0a;
  header[1] = 5;
  header[2] = options.encoding ?? 0;
  header[3] = options.bitsPerPlane;
  header.writeUInt16LE(options.width - 1, 8);
  header.writeUInt16LE(options.height - 1, 10);
  (options.headerPalette ?? []).forEach(([r, g, b], i) => {
    header[16 + i * 3] = r;
    header[17 + i * 3] = g;
    header[18 + i * 3] = b;
  });
  header[65] = options.planes;
  const bytesPerLine = Math.ceil((options.width * options.bitsPerPlane) / 8);
  header.writeUInt16LE(bytesPerLine + (bytesPerLine % 2), 66);
  const trailer = options.trailerPalette
    ? Buffer.concat([Buffer.from([0x0c]), Buffer.from(options.trailerPalette.flat())])
    : Buffer.alloc(0);
  return Buffer.concat([header, options.rows, trailer]);
}

function sgiFile(options: {
  width: number;
  height: number;
  channels: number;
  bytesPerChannel?: number;
  storage?: number;
  /** Stored scanline payloads in table order (channel, bottom row first). */
  scanlines: Buffer[];
}): Buffer {
  const header = Buffer.alloc(512);
  header.writeUInt16BE(474, 0);
  header[2] = options.storage ?? 0;
  header[3] = options.bytesPerChannel ?? 1;
  header.writeUInt16BE(options.channels > 1 ? 3 : 2, 4);
  header.writeUInt16BE(options.width, 6);
  header.writeUInt16BE(options.height, 8);
  header.writeUInt16BE(options.channels, 10);
  if ((options.storage ?? 0) === 0) return Buffer.concat([header, ...options.scanlines]);
  const entries = options.height * options.channels;
  const tables = Buffer.alloc(entries * 8);
  let cursor = 512 + entries * 8;
  options.scanlines.forEach((scanline, i) => {
    tables.writeUInt32BE(cursor, i * 4);
    tables.writeUInt32BE(scanline.length, entries * 4 + i * 4);
    cursor += scanline.length;
  });
  return Buffer.concat([header, tables, ...options.scanlines]);
}

function iffChunk(id: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.write(id, 0, 'ascii');
  head.writeUInt32BE(data.length, 4);
  return Buffer.concat([head, data, data.length % 2 ? Buffer.from([0]) : Buffer.alloc(0)]);
}

function iffFile(options: {
  width: number;
  height: number;
  planes: number;
  body: Buffer;
  palette?: Array<[number, number, number]>;
  camg?: number;
  masking?: number;
  compression?: number;
  transparentColor?: number;
  form?: string;
}): Buffer {
  const bmhd = Buffer.alloc(20);
  bmhd.writeUInt16BE(options.width, 0);
  bmhd.writeUInt16BE(options.height, 2);
  bmhd[8] = options.planes;
  bmhd[9] = options.masking ?? 0;
  bmhd[10] = options.compression ?? 0;
  bmhd.writeUInt16BE(options.transparentColor ?? 0, 12);
  bmhd[14] = 10;
  bmhd[15] = 11;
  bmhd.writeUInt16BE(options.width, 16);
  bmhd.writeUInt16BE(options.height, 18);
  const chunks = [iffChunk('BMHD', bmhd)];
  if (options.palette) chunks.push(iffChunk('CMAP', Buffer.from(options.palette.flat())));
  if (options.camg !== undefined) {
    const camg = Buffer.alloc(4);
    camg.writeUInt32BE(options.camg, 0);
    chunks.push(iffChunk('CAMG', camg));
  }
  chunks.push(iffChunk(options.form === 'ACBM' ? 'ABIT' : 'BODY', options.body));
  const form = Buffer.concat(chunks);
  const head = Buffer.alloc(12);
  head.write('FORM', 0, 'ascii');
  head.writeUInt32BE(4 + form.length, 4);
  head.write(options.form ?? 'ILBM', 8, 'ascii');
  return Buffer.concat([head, form]);
}

/** Planar ILBM body from per-pixel index values (rowBytes word-aligned). */
function planarBody(
  width: number,
  height: number,
  planes: number,
  indexAt: (x: number, y: number) => number,
  maskAt?: (x: number, y: number) => number,
): Buffer {
  const rowBytes = Math.ceil(width / 16) * 2;
  const planeRows = planes + (maskAt ? 1 : 0);
  const body = Buffer.alloc(rowBytes * height * planeRows);
  for (let y = 0; y < height; y++)
    for (let plane = 0; plane < planeRows; plane++)
      for (let x = 0; x < width; x++) {
        const bit = maskAt && plane === planes ? maskAt(x, y) : (indexAt(x, y) >> plane) & 1;
        if (bit) {
          const at = (y * planeRows + plane) * rowBytes + Math.floor(x / 8);
          body[at] = (body[at] ?? 0) | (0x80 >> (x % 8));
        }
      }
  return body;
}

/* ---------------- DPX ---------------- */

describe('DPX read', () => {
  test('10-bit printing density linearises black/white/above-white into a master', () => {
    const image = decodeDpx(
      dpxFile({
        data: filled10([
          [685, 685, 685],
          [95, 95, 95],
        ]),
      }),
    );
    expect(image.width).toBe(2);
    expect(image.masterBitDepth).toBe(16);
    expect(image.linear?.[0]).toBeCloseTo(1, 6);
    expect(image.linear?.[4]).toBeCloseTo(0, 6);
    expect([...image.data.slice(0, 4)]).toEqual([255, 255, 255, 255]);
    const bright = decodeDpx(dpxFile({ width: 1, data: filled10([[1023, 685, 95]]) }));
    expect(bright.linear?.[0]).toBeGreaterThan(10);
    expect(bright.linear?.[1]).toBeCloseTo(1, 6);
    expect(bright.linear?.[2]).toBeCloseTo(0, 6);
  });

  test('little-endian, packed 12-bit and filled method B layouts', () => {
    const le = decodeDpx(
      dpxFile({
        little: true,
        transfer: 22,
        colorimetry: 6,
        data: filled10(
          [
            [1023, 512, 0],
            [0, 0, 1023],
          ],
          true,
        ),
      }),
    );
    expect(le.linear?.[0]).toBeCloseTo(1, 6);
    expect(le.linear?.[6]).toBeCloseTo(1, 6);
    const packed12 = decodeDpx(
      dpxFile({
        bits: 12,
        packing: 0,
        transfer: 22,
        colorimetry: 6,
        data: packedDatums([4095, 2048, 0, 0, 0, 4095], 12),
      }),
    );
    expect(packed12.linear?.[0]).toBeCloseTo(1, 6);
    expect(packed12.linear?.[1]).toBeCloseTo(0.214, 3);
    expect(packed12.linear?.[6]).toBeCloseTo(1, 6);
    const filledB = Buffer.alloc(8);
    filledB.writeUInt32BE(((1023 << 20) | (512 << 10)) >>> 0, 0);
    filledB.writeUInt32BE(1023, 4);
    const methodB = decodeDpx(dpxFile({ packing: 2, transfer: 22, colorimetry: 6, data: filledB }));
    expect(methodB.linear?.[0]).toBeCloseTo(1, 6);
    expect(methodB.linear?.[6]).toBeCloseTo(1, 6);
  });

  test('8-bit exact, 16-bit master, float and half sources', () => {
    const eight = decodeDpx(
      dpxFile({
        bits: 8,
        packing: 0,
        transfer: 22,
        colorimetry: 6,
        data: Buffer.from([128, 64, 32, 0, 255, 255, 0, 0]),
      }),
    );
    expect(eight.masterBitDepth).toBeUndefined();
    expect([...eight.data.slice(0, 8)]).toEqual([128, 64, 32, 255, 0, 255, 255, 255]);
    const sixteen = Buffer.alloc(12);
    [65535, 32768, 0, 0, 0, 65535].forEach((v, i) => {
      sixteen.writeUInt16BE(v, i * 2);
    });
    const image16 = decodeDpx(
      dpxFile({ bits: 16, packing: 0, transfer: 22, colorimetry: 6, data: sixteen }),
    );
    expect(image16.masterBitDepth).toBe(16);
    expect(image16.linear?.[0]).toBeCloseTo(1, 6);
    expect(image16.data[0]).toBe(255);
    expect(image16.data[1]).toBe(128);
    const floats = Buffer.alloc(24);
    [4, 0.5, -0.25, 0, 0, 2].forEach((v, i) => {
      floats.writeFloatBE(v, i * 4);
    });
    const floatImage = decodeDpx(
      dpxFile({ bits: 32, packing: 0, transfer: 2, colorimetry: 6, data: floats }),
    );
    expect(floatImage.masterBitDepth).toBe(32);
    expect(floatImage.linear?.[0]).toBeCloseTo(4, 6);
    expect(floatImage.linear?.[2]).toBeCloseTo(-0.25, 6);
    const half = Buffer.alloc(12);
    [0x3c00, 0x3800, 0x0000, 0x0000, 0x0000, 0x4000].forEach((v, i) => {
      half.writeUInt16BE(v, i * 2);
    });
    const halfImage = decodeDpx(
      dpxFile({ bits: 253, packing: 0, transfer: 2, colorimetry: 6, data: half }),
    );
    expect(halfImage.masterBitDepth).toBe(32);
    expect(halfImage.linear?.[0]).toBeCloseTo(1, 6);
    expect(halfImage.linear?.[6]).toBeCloseTo(2, 6);
  });

  test('run-length encoding, YCbCr 4:4:4/4:2:2 and a separate alpha element', () => {
    // Flag datum 5 = run of 2, then one RGB pixel, packed LSB-first.
    const rle = decodeDpx(
      dpxFile({
        encoding: 1,
        transfer: 22,
        colorimetry: 6,
        data: packedDatums([5, 1023, 0, 0], 10),
      }),
    );
    expect(rle.linear?.[0]).toBeCloseTo(1, 6);
    expect(rle.linear?.[4]).toBeCloseTo(1, 6);
    const ycbcr = decodeDpx(
      dpxFile({
        descriptor: 102,
        bits: 8,
        packing: 0,
        transfer: 6,
        colorimetry: 6,
        lowCode: 16,
        highCode: 235,
        data: Buffer.from([128, 235, 128, 128, 16, 128, 0, 0]),
      }),
    );
    expect([...ycbcr.data.slice(0, 8)]).toEqual([255, 255, 255, 255, 0, 0, 0, 255]);
    const subsampled = decodeDpx(
      dpxFile({
        descriptor: 100,
        bits: 8,
        packing: 0,
        transfer: 6,
        colorimetry: 6,
        lowCode: 16,
        highCode: 235,
        data: Buffer.from([128, 235, 128, 16]),
      }),
    );
    expect([...subsampled.data.slice(0, 8)]).toEqual([255, 255, 255, 255, 0, 0, 0, 255]);
    const withAlpha = decodeDpx(
      dpxFile({
        data: filled10([
          [685, 685, 685],
          [685, 685, 685],
        ]),
        extraElements: [
          { descriptor: 4, bits: 8, transfer: 0, data: Buffer.from([128, 255, 0, 0]) },
        ],
      }),
    );
    expect(withAlpha.linear?.[3]).toBeCloseTo(128 / 255, 6);
    expect(withAlpha.linear?.[7]).toBeCloseTo(1, 6);
  });

  test('orientation, PQ transfer, BT.2020 primaries and named refusals', () => {
    const flipped = decodeDpx(
      dpxFile({
        bits: 8,
        packing: 0,
        transfer: 22,
        colorimetry: 6,
        orientation: 1,
        data: Buffer.from([255, 0, 0, 0, 0, 255, 0, 0]),
      }),
    );
    expect([...flipped.data.slice(0, 8)]).toEqual([0, 0, 255, 255, 255, 0, 0, 255]);
    const pqData = Buffer.alloc(12);
    [0.75, 0.75, 0.75, 1, 1, 1].forEach((v, i) => {
      pqData.writeUInt16BE(Math.round(v * 65535), i * 2);
    });
    const pq = decodeDpx(
      dpxFile({ bits: 16, packing: 0, transfer: 17, colorimetry: 14, data: pqData }),
    );
    expect(pq.masterBitDepth).toBe(32);
    // PQ 0.75 is about 1000 nits = linear 10 at 100 nits = 1.0;
    // white stays white through the primaries conversion.
    expect(pq.linear?.[0]).toBeGreaterThan(5);
    expect(pq.linear?.[0]).toBeCloseTo(pq.linear?.[1] ?? 0, 4);
    expect(pq.linear?.[4]).toBeCloseTo(100, 0);
    expect(() =>
      decodeDpx(
        dpxFile({
          transfer: 13,
          colorimetry: 13,
          data: filled10([
            [0, 0, 0],
            [0, 0, 0],
          ]),
        }),
      ),
    ).toThrow(/ADX/);
    expect(() =>
      decodeDpx(
        dpxFile({
          descriptor: 9,
          data: filled10([
            [0, 0, 0],
            [0, 0, 0],
          ]),
        }),
      ),
    ).toThrow(/descriptor 9/);
    expect(() => decodeDpx(Buffer.from('SDPX short'))).toThrow(/truncated/);
    expect(() => decodeDpx(Buffer.from('nope'))).toThrow(/Not a DPX/);
  });
});

/* ---------------- Cineon ---------------- */

describe('Cineon read', () => {
  test('10-bit printing density, cell packing 5, master landing', () => {
    const image = decodeCineon(
      cineonFile({
        data: filled10([
          [685, 685, 685],
          [95, 95, 95],
        ]),
      }),
    );
    expect(image.masterBitDepth).toBe(16);
    expect(image.linear?.[0]).toBeCloseTo(1, 6);
    expect(image.linear?.[4]).toBeCloseTo(0, 6);
    expect(image.note).toContain('printing-density');
  });

  test('tight packing, right-justified cells and pack-across flag', () => {
    // Tight MSB-first: two 10-bit pixels of (1023,0,0) and (0,0,1023).
    const datums = [1023, 0, 0, 0, 0, 1023];
    const bits: number[] = [];
    for (const datum of datums) for (let b = 9; b >= 0; b--) bits.push((datum >> b) & 1);
    const tight = Buffer.alloc(Math.ceil(bits.length / 8));
    bits.forEach((bit, i) => {
      if (bit) tight[Math.floor(i / 8)] = (tight[Math.floor(i / 8)] ?? 0) | (0x80 >> (i % 8));
    });
    const tightImage = decodeCineon(
      cineonFile({ designators: [4, 5, 6], packing: 0, data: tight }),
    );
    expect(tightImage.linear?.[0]).toBeCloseTo(1, 6);
    expect(tightImage.linear?.[6]).toBeCloseTo(1, 6);
    // Packing 6: field group right-justified in the 32-bit cell.
    const right = Buffer.alloc(8);
    right.writeUInt32BE(((1023 << 20) | (512 << 10)) >>> 0, 0);
    right.writeUInt32BE(1023, 4);
    const rightImage = decodeCineon(
      cineonFile({ designators: [4, 5, 6], packing: 6, data: right }),
    );
    expect(rightImage.linear?.[0]).toBeCloseTo(1, 6);
    expect(rightImage.linear?.[6]).toBeCloseTo(1, 6);
    // Packing 0x85: 8-bit samples pack four to a 32-bit cell across pixels.
    const across = decodeCineon(
      cineonFile({
        designators: [4, 5, 6],
        bits: 8,
        packing: 0x85,
        data: Buffer.from([255, 0, 0, 0, 0, 255, 0, 0]),
      }),
    );
    expect([...across.data.slice(0, 8)]).toEqual([255, 0, 0, 255, 0, 0, 255, 255]);
  });

  test('line and channel interleave, grey and little-endian', () => {
    const line = decodeCineon(
      cineonFile({
        designators: [4, 5, 6],
        bits: 8,
        packing: 1,
        interleave: 1,
        width: 2,
        height: 2,
        // Per line: R row, G row, B row (8-bit cells).
        data: Buffer.from([255, 0, 0, 255, 0, 0, 0, 0, 255, 255, 0, 0]),
      }),
    );
    expect([...line.data.slice(0, 8)]).toEqual([255, 0, 0, 255, 0, 255, 0, 255]);
    const channel = decodeCineon(
      cineonFile({
        designators: [4, 5, 6],
        bits: 8,
        packing: 1,
        interleave: 2,
        data: Buffer.from([255, 0, 0, 255, 0, 0]),
      }),
    );
    expect([...channel.data.slice(0, 8)]).toEqual([255, 0, 0, 255, 0, 255, 0, 255]);
    const smallCells = decodeCineon(
      cineonFile({
        designators: [4, 5, 6],
        bits: 8,
        packing: 1,
        data: Buffer.from([255, 0, 0, 0, 255, 0]),
      }),
    );
    expect([...smallCells.data.slice(0, 8)]).toEqual([255, 0, 0, 255, 0, 255, 0, 255]);
    const grey = decodeCineon(
      cineonFile({ designators: [0], bits: 8, packing: 1, data: Buffer.from([200, 40]) }),
    );
    expect([...grey.data.slice(0, 8)]).toEqual([200, 200, 200, 255, 40, 40, 40, 255]);
    const leData = Buffer.alloc(8);
    leData.writeUInt32LE(((685 << 22) | (685 << 12) | (685 << 2)) >>> 0, 0);
    leData.writeUInt32LE(((95 << 22) | (95 << 12) | (95 << 2)) >>> 0, 4);
    const le = decodeCineon(cineonFile({ little: true, data: leData }));
    expect(le.linear?.[0]).toBeCloseTo(1, 6);
    expect(() => decodeCineon(Buffer.from('nope'))).toThrow(/truncated|Not a Cineon/);
  });
});

/* ---------------- PCX / SGI / IFF ---------------- */

describe('PCX read', () => {
  test('RGB RLE planes, indexed trailer palette, monochrome and 16-colour', () => {
    // 4x1 RGB: R row, G row, B row, each RLE-coded.
    const rgb = decodePcx(
      pcxFile({
        width: 4,
        height: 1,
        bitsPerPlane: 8,
        planes: 3,
        encoding: 1,
        rows: Buffer.from([0xc4, 128, 0xc4, 64, 0xc4, 32]),
      }),
    );
    expect([...rgb.data.slice(0, 8)]).toEqual([128, 64, 32, 255, 128, 64, 32, 255]);
    const palette = Array.from({ length: 256 }, (_, i) =>
      i === 7
        ? ([10, 20, 30] as [number, number, number])
        : ([0, 0, 0] as [number, number, number]),
    );
    const indexed = decodePcx(
      pcxFile({
        width: 4,
        height: 1,
        bitsPerPlane: 8,
        planes: 1,
        rows: Buffer.from([7, 0, 7, 0]),
        trailerPalette: palette,
      }),
    );
    expect([...indexed.data.slice(0, 8)]).toEqual([10, 20, 30, 255, 0, 0, 0, 255]);
    const mono = decodePcx(
      pcxFile({
        width: 8,
        height: 1,
        bitsPerPlane: 1,
        planes: 1,
        rows: Buffer.from([0b10100000, 0]),
      }),
    );
    expect([...mono.data.slice(0, 12)]).toEqual([
      255, 255, 255, 255, 0, 0, 0, 255, 255, 255, 255, 255,
    ]);
    // 16-colour: four 1-bit planes, pixel index 9 then 2.
    const sixteen = decodePcx(
      pcxFile({
        width: 8,
        height: 1,
        bitsPerPlane: 1,
        planes: 4,
        rows: Buffer.from([0b10000000, 0, 0b01000000, 0, 0, 0, 0b10000000, 0]),
        headerPalette: Array.from({ length: 16 }, (_, i) =>
          i === 9
            ? ([1, 2, 3] as [number, number, number])
            : ([0, 0, 0] as [number, number, number]),
        ),
      }),
    );
    expect([...sixteen.data.slice(0, 4)]).toEqual([1, 2, 3, 255]);
    expect(() => decodePcx(Buffer.from([0x0a, 5]))).toThrow(/Not a PCX/);
  });
});

describe('SGI read', () => {
  test('verbatim bottom-to-top rows, RLE packets and 16-bit master', () => {
    // 2x2 RGB verbatim: channel planes, bottom row stored first.
    const verbatim = decodeSgi(
      sgiFile({
        width: 2,
        height: 2,
        channels: 3,
        scanlines: [
          Buffer.from([0, 0, 255, 0]), // R: bottom row, then top row
          Buffer.from([0, 0, 0, 255]), // G
          Buffer.from([255, 255, 0, 0]), // B
        ],
      }),
    );
    expect([...verbatim.data.slice(0, 8)]).toEqual([255, 0, 0, 255, 0, 255, 0, 255]);
    expect([...verbatim.data.slice(8, 16)]).toEqual([0, 0, 255, 255, 0, 0, 255, 255]);
    const rle = decodeSgi(
      sgiFile({
        width: 4,
        height: 1,
        channels: 3,
        storage: 1,
        scanlines: [
          Buffer.from([0x84, 10, 20, 30, 40]),
          Buffer.from([4, 99]),
          Buffer.from([0x82, 1, 2, 2, 3]),
        ],
      }),
    );
    expect([...rle.data.slice(0, 16)]).toEqual([
      10, 99, 1, 255, 20, 99, 2, 255, 30, 99, 3, 255, 40, 99, 3, 255,
    ]);
    const row16 = Buffer.alloc(8);
    [65535, 32768, 0, 0].forEach((v, i) => {
      row16.writeUInt16BE(v, i * 2);
    });
    const gray16 = decodeSgi(
      sgiFile({
        width: 4,
        height: 1,
        channels: 1,
        bytesPerChannel: 2,
        scanlines: [row16],
      }),
    );
    expect(gray16.masterBitDepth).toBe(16);
    expect(gray16.data[0]).toBe(255);
    expect(gray16.data[4]).toBe(128);
    expect(gray16.linear?.[0]).toBeCloseTo(1, 6);
    expect(() => decodeSgi(Buffer.from('nope'))).toThrow(/Not an SGI/);
  });
});

describe('IFF ILBM read', () => {
  const palette: Array<[number, number, number]> = [
    [0, 0, 0],
    [255, 0, 0],
    [0, 255, 0],
    [0, 0, 255],
  ];
  test('indexed planar with mask plane, ByteRun1 and transparent colour', () => {
    const body = planarBody(
      4,
      1,
      2,
      (x) => [1, 2, 3, 0][x]!,
      (x) => (x === 1 ? 0 : 1),
    );
    const masked = decodeIff(
      iffFile({ width: 4, height: 1, planes: 2, body, palette, masking: 1 }),
    );
    expect([...masked.data.slice(0, 16)]).toEqual([
      255, 0, 0, 255, 0, 255, 0, 0, 0, 0, 255, 255, 0, 0, 0, 255,
    ]);
    const raw = planarBody(4, 1, 2, (x) => [1, 2, 3, 0][x]!);
    const compressed = Buffer.concat([Buffer.from([raw.length - 1]), raw]);
    const byterun = decodeIff(
      iffFile({
        width: 4,
        height: 1,
        planes: 2,
        body: compressed,
        palette,
        compression: 1,
        masking: 2,
        transparentColor: 3,
      }),
    );
    expect([...byterun.data.slice(8, 12)]).toEqual([0, 0, 255, 0]);
    expect([...byterun.data.slice(0, 4)]).toEqual([255, 0, 0, 255]);
  });

  test('HAM6, Extra Half-Brite, 24-plane direct and PBM chunky', () => {
    const hamPalette: Array<[number, number, number]> = [
      [0, 0, 0],
      [255, 0, 0],
      ...Array.from({ length: 14 }, () => [0, 0, 0] as [number, number, number]),
    ];
    const ham = decodeIff(
      iffFile({
        width: 4,
        height: 1,
        planes: 6,
        body: planarBody(4, 1, 6, (x) => [0b000001, 0b011111, 0b100000, 0b111111][x]!),
        palette: hamPalette,
        camg: 0x0800,
      }),
    );
    expect([...ham.data.slice(0, 16)]).toEqual([
      255, 0, 0, 255, 255, 0, 255, 255, 0, 0, 255, 255, 0, 255, 255, 255,
    ]);
    const ehbPalette: Array<[number, number, number]> = [
      [0, 0, 0],
      [200, 100, 50],
      ...Array.from({ length: 30 }, () => [0, 0, 0] as [number, number, number]),
    ];
    const ehb = decodeIff(
      iffFile({
        width: 2,
        height: 1,
        planes: 6,
        body: planarBody(2, 1, 6, (x) => [33, 1][x]!),
        palette: ehbPalette,
        camg: 0x0080,
      }),
    );
    expect([...ehb.data.slice(0, 8)]).toEqual([100, 50, 25, 255, 200, 100, 50, 255]);
    const directBody = Buffer.alloc(2 * 24);
    const values = [0x80, 0x40, 0x20];
    values.forEach((value, channel) => {
      for (let bit = 0; bit < 8; bit++)
        if ((value >> bit) & 1) directBody[(channel * 8 + bit) * 2] = 0x80;
    });
    const direct = decodeIff(iffFile({ width: 16, height: 1, planes: 24, body: directBody }));
    expect([...direct.data.slice(0, 4)]).toEqual([128, 64, 32, 255]);
    const pbm = decodeIff(
      iffFile({
        width: 4,
        height: 1,
        planes: 2,
        body: Buffer.from([1, 2, 3, 0]),
        palette,
        form: 'PBM ',
      }),
    );
    expect([...pbm.data.slice(0, 8)]).toEqual([255, 0, 0, 255, 0, 255, 0, 255]);
    expect(() =>
      decodeIff(iffFile({ width: 2, height: 1, planes: 8, body: Buffer.alloc(16), form: 'RGB8' })),
    ).toThrow(/RGB8/);
  });
});

/* ---------------- registry, classification, document flow ---------------- */

describe('legacy format registry and document flow', () => {
  test('registry states read/write honestly and magic detection wins', () => {
    const byId = (id: string) => FORMAT_REGISTRY.find((entry) => entry.id === id);
    expect(byId('cineon')?.read).toBe('partial');
    expect(byId('dpx')?.read).toBe('partial');
    expect(byId('pcx')?.read).toBe('full');
    expect(byId('sgi')?.read).toBe('partial');
    expect(byId('iff')?.read).toBe('partial');
    expect(byId('cineon')?.write).toBe('partial');
    expect(byId('dpx')?.write).toBe('partial');
    expect(byId('pcx')?.write).toBe('full');
    expect(byId('sgi')?.write).toBe('partial');
    expect(byId('iff')?.write).toBe('partial');
    expect(
      detectFormat(
        dpxFile({
          data: filled10([
            [685, 685, 685],
            [95, 95, 95],
          ]),
        }),
      ),
    ).toBe('dpx');
    expect(
      detectFormat(
        cineonFile({
          data: filled10([
            [685, 685, 685],
            [95, 95, 95],
          ]),
        }),
      ),
    ).toBe('cineon');
    expect(detectFormat(Buffer.from('FORM....AIFF'))).toBeNull();
    const decisions = classifyDrop(['a.cin', 'b.dpx', 'c.pcx', 'd.sgi', 'e.iff'], 'document');
    expect(decisions.map((d) => d.action)).toEqual(['open', 'open', 'open', 'open', 'open']);
    expect(decisions.map((d) => d.format)).toEqual(['cineon', 'dpx', 'pcx', 'sgi', 'iff']);
    const placed = classifyBytes(
      'frame.bin',
      dpxFile({
        data: filled10([
          [685, 685, 685],
          [95, 95, 95],
        ]),
      }),
    );
    expect(placed.format).toBe('dpx');
    expect(placed.action).toBe('place');
  });

  test('open, import and place land masters and 8-bit documents', async () => {
    const dpx = dpxFile({
      data: filled10([
        [685, 685, 685],
        [1023, 95, 95],
      ]),
    });
    const opened = await importImage('frame.dpx', dpx);
    expect(opened.bitDepth).toBe(16);
    expect(masterPixels(opened.layers[0]!)?.rgba[0]).toBeCloseTo(1, 6);
    expect(masterPixels(opened.layers[0]!)?.rgba[4]).toBeGreaterThan(10);

    const pcx = pcxFile({
      width: 4,
      height: 1,
      bitsPerPlane: 8,
      planes: 3,
      encoding: 1,
      rows: Buffer.from([0xc4, 128, 0xc4, 64, 0xc4, 32]),
    });
    const imported = await importDocumentFormat('sprite.pcx', pcx);
    expect(imported.format).toBe('pcx');
    expect(imported.doc.width).toBe(4);
    expect(imported.doc.bitDepth ?? 8).toBe(8);

    const row16 = Buffer.alloc(4);
    row16.writeUInt16BE(65535, 0);
    row16.writeUInt16BE(0, 2);
    const sgi = sgiFile({
      width: 2,
      height: 1,
      channels: 1,
      bytesPerChannel: 2,
      scanlines: [row16],
    });
    const source = await decodeImportSource('scan.sgi', sgi);
    expect(source.format).toBe('sgi');
    expect(source.masterBitDepth).toBe(16);
    const doc = await createDocument('placed', 2, 1, { background: 'transparent' });
    const layer = await placeIntoDocument(doc, { name: 'scan.sgi', buffer: sgi });
    expect(doc.bitDepth).toBe(16);
    expect(masterPixels(layer)?.rgba[0]).toBeCloseTo(1, 6);

    const iff = iffFile({
      width: 4,
      height: 1,
      planes: 2,
      body: planarBody(4, 1, 2, (x) => [1, 2, 3, 0][x]!),
      palette: [
        [0, 0, 0],
        [255, 0, 0],
        [0, 255, 0],
        [0, 0, 255],
      ],
    });
    const iffSource = await decodeImportSource('pic.iff', iff);
    expect(iffSource.format).toBe('iff');
    expect(iffSource.width).toBe(4);
    const cineon = cineonFile({
      data: filled10([
        [685, 685, 685],
        [95, 95, 95],
      ]),
    });
    const cineonDoc = await importImage('frame.cin', cineon);
    expect(cineonDoc.bitDepth).toBe(16);
    expect(masterPixels(cineonDoc.layers[0]!)?.rgba[0]).toBeCloseTo(1, 6);
  }, 60_000);

  // ffmpeg cross-checks, one named test per format so a failure
  // names the exact leg (encoder/decoder behaviour varies by
  // ffmpeg build: distro 6.1 in CI, newer on dev hosts).
  const withLegacyCrossDir = async (
    body: (
      dir: string,
      generate: (name: string, pixFmt: string) => Promise<Buffer>,
    ) => Promise<void>,
  ) => {
    if (!(await hasFfmpeg())) return;
    const dir = await mkdtemp(join(tmpdir(), 'dockflow-legacy-cross-'));
    try {
      const generate = async (name: string, pixFmt: string) => {
        const path = join(dir, name);
        const rawPath = join(dir, 'input.rgb');
        await writeFile(
          rawPath,
          Buffer.from(Array.from({ length: 8 }, () => [128, 64, 32]).flat()),
        );
        await run('ffmpeg', [
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          '-f',
          'rawvideo',
          '-pix_fmt',
          'rgb24',
          '-s',
          '4x2',
          '-i',
          rawPath,
          '-frames:v',
          '1',
          // Raw RGB is full-range; say so explicitly, otherwise
          // some ffmpeg builds convert to 10-bit GBR as limited
          // range and the cross-decode value shifts.
          '-color_range',
          'pc',
          '-pix_fmt',
          pixFmt,
          path,
        ]);
        return readFile(path);
      };
      await body(dir, generate);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  };

  test('ffmpeg-written DPX decodes here', async () => {
    await withLegacyCrossDir(async (_dir, generate) => {
      const bytes = await generate('ours.dpx', 'gbrp10le');
      const dpx = decodeDpx(bytes);
      // ffmpeg <= 8.0 tags DPX transfer=2 (linear), so the
      // decoder converts 128/255 linear to ~188 sRGB; newer
      // builds tag transfer=4 (unspecified video) and the value
      // stays ~128. Assert the exact leg the header declares.
      const transfer = bytes[801];
      const detail = `transfer ${transfer} first pixel ${[...dpx.data.slice(0, 4)]}`;
      if (transfer === 2) {
        expect(dpx.data[0], detail).toBeGreaterThan(180);
        expect(dpx.data[0], detail).toBeLessThan(196);
      } else {
        expect(dpx.data[0], detail).toBeGreaterThan(110);
        expect(dpx.data[0], detail).toBeLessThan(145);
      }
    });
  }, 60_000);

  test('ffmpeg-written PCX decodes here', async () => {
    await withLegacyCrossDir(async (_dir, generate) => {
      const pcx = decodePcx(await generate('ours.pcx', 'rgb24'));
      expect([...pcx.data.slice(0, 3)]).toEqual([128, 64, 32]);
    });
  }, 60_000);

  test('ffmpeg-written SGI decodes here', async () => {
    await withLegacyCrossDir(async (_dir, generate) => {
      // The SGI encoder gained 16-bit pixel formats in newer ffmpeg;
      // older builds (distro 6.1 in CI) write 8-bit only. Cross-decode
      // whichever depth the installed encoder actually supports.
      const { stdout: sgiEncoder } = await run('ffmpeg', ['-hide_banner', '-h', 'encoder=sgi']);
      if (sgiEncoder.includes('rgb48be')) {
        const sgi = decodeSgi(await generate('ours.sgi', 'rgb48be'));
        expect(sgi.masterBitDepth).toBe(16);
        // 16-bit sample 128<<8 previews at 127 (32768/65535 in sRGB).
        expect([...sgi.data.slice(0, 3)]).toEqual([127, 64, 32]);
      } else {
        const sgi = decodeSgi(await generate('ours.sgi', 'rgb24'));
        expect(sgi.masterBitDepth).toBeUndefined();
        expect([...sgi.data.slice(0, 3)]).toEqual([128, 64, 32]);
      }
    });
  }, 60_000);

  test('crafted DPX decodes in ffmpeg', async () => {
    await withLegacyCrossDir(async (dir) => {
      const craftedDpx = join(dir, 'crafted.dpx');
      await writeFile(
        craftedDpx,
        dpxFile({
          transfer: 4,
          colorimetry: 4,
          data: filled10([
            [1023, 512, 0],
            [0, 0, 1023],
          ]),
        }),
      );
      const { stdout: dpxRaw } = await run(
        'ffmpeg',
        [
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          '-i',
          craftedDpx,
          '-pix_fmt',
          'rgb24',
          '-f',
          'rawvideo',
          '-',
        ],
        { encoding: 'buffer' },
      );
      expect([...(dpxRaw as Buffer).subarray(0, 6)]).toEqual([255, 128, 0, 0, 0, 255]);
    });
  }, 60_000);

  test('crafted IFF decodes in ffmpeg', async () => {
    await withLegacyCrossDir(async (dir) => {
      const craftedIff = join(dir, 'crafted.iff');
      await writeFile(
        craftedIff,
        iffFile({
          width: 4,
          height: 1,
          planes: 2,
          body: planarBody(4, 1, 2, (x) => [1, 2, 3, 0][x]!),
          palette: [
            [0, 0, 0],
            [255, 0, 0],
            [0, 255, 0],
            [0, 0, 255],
          ],
        }),
      );
      const { stdout: iffRaw } = await run(
        'ffmpeg',
        [
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          '-i',
          craftedIff,
          '-pix_fmt',
          'rgb24',
          '-f',
          'rawvideo',
          '-',
        ],
        { encoding: 'buffer' },
      );
      expect([...(iffRaw as Buffer).subarray(0, 6)]).toEqual([255, 0, 0, 0, 255, 0]);
    });
  }, 60_000);
});
