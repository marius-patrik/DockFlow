/**
 * Legacy/film format writers (Cineon, DPX, PCX, SGI, IFF ILBM),
 * the write half of the readers in `image-cineon.ts`, `image-dpx.ts`
 * and `image-pcx-sgi-iff.ts`. Every encoder takes the linear sRGB
 * straight-alpha float composite, so >8-bit and HDR documents keep
 * their headroom wherever the format carries it: Cineon/DPX write
 * printing-density codes by default (the film interchange form,
 * black 95 / white 685, the exact inverse of the reader), DPX also
 * writes sRGB/BT.709/linear and 32-bit float, SGI writes 16-bit,
 * and PCX/IFF write 8-bit RGB(A). Formats without an alpha channel
 * in the chosen form (Cineon density, PCX/IFF without alpha)
 * premultiply over black, stated in the format registry; alpha is
 * configurable wherever the format carries it.
 */
import { linearToSrgbEncoded } from './image-depth';
import { checkLegacySize, type LegacyFormatId } from './image-legacy-shared';

export interface LegacyWriteOptions {
  /** Cineon/DPX/SGI sample depth; defaults per format at export. */
  bitDepth?: 8 | 10 | 12 | 16 | 32 | undefined;
  /** Write the alpha channel where the format carries one. */
  alpha?: boolean | undefined;
  /** PCX/SGI/IFF compression (RLE / ByteRun1); default on. */
  compression?: boolean | undefined;
  /** Cineon channel form; density (default) or Rec.709 RGB(A). */
  cineonMode?: 'density' | 'rec709' | undefined;
  /** DPX transfer characteristic; density (default). */
  dpxTransfer?: 'density' | 'srgb' | 'bt709' | 'linear' | undefined;
}

const clamp01 = (value: number): number =>
  Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;

/** Scene-linear light to Kodak printing-density code (10-bit scale). */
export function linearToPrintingDensity(linear: number): number {
  const black = 10 ** (((95 - 685) * 0.002) / 0.6);
  const light = Math.max(0, Number.isFinite(linear) ? linear : 0) * (1 - black) + black;
  return 685 + (0.6 / 0.002) * Math.log10(light);
}

/** Linear light to BT.709 OETF-encoded signal (inverse of the reader). */
function linearToVideo(linear: number, bits: number): number {
  const alpha = bits >= 12 ? 1.0993 : 1.099;
  const beta = bits >= 12 ? 0.0181 : 0.018;
  if (linear < 0) return -linearToVideo(-linear, bits);
  return linear < beta ? 4.5 * linear : alpha * linear ** 0.45 - (alpha - 1);
}

function checkPixels(format: string, width: number, height: number, rgba: Float32Array): void {
  checkLegacySize(format, width, height);
  if (rgba.length !== width * height * 4)
    throw new Error(`${format} write got ${rgba.length} samples for ${width}x${height}.`);
}

function checkU16Size(format: string, width: number, height: number): void {
  if (width > 65535 || height > 65535)
    throw new Error(`${format} write size ${width}x${height} exceeds the 65535 header limit.`);
}

/** Encoded 8-bit sRGB bytes, premultiplied over black without alpha. */
function encoded8(rgba: Float32Array, alpha: boolean): Uint8Array {
  const out = new Uint8Array(rgba.length);
  for (let at = 0; at < rgba.length; at += 4) {
    const a = clamp01(rgba[at + 3] ?? 1);
    for (let channel = 0; channel < 3; channel++) {
      const linear = (rgba[at + channel] ?? 0) * (alpha ? 1 : a);
      out[at + channel] = Math.round(clamp01(linearToSrgbEncoded(linear)) * 255);
    }
    out[at + 3] = Math.round(a * 255);
  }
  return out;
}

/* ---------------- Cineon ---------------- */

export function encodeCineon(
  width: number,
  height: number,
  rgba: Float32Array,
  options: LegacyWriteOptions = {},
): Buffer {
  checkPixels('Cineon', width, height, rgba);
  const bits = options.bitDepth ?? 10;
  if (![8, 10, 12, 16].includes(bits))
    throw new Error(`Cineon write bit depth ${bits} is not written (8/10/12/16 are).`);
  const mode = options.cineonMode ?? 'density';
  const alpha = mode === 'rec709' && (options.alpha ?? true);
  const channels = alpha ? 4 : 3;
  const designators = mode === 'density' ? [1, 2, 3] : alpha ? [4, 5, 6, 0] : [4, 5, 6];
  const maxCode = 2 ** bits - 1;
  const code = (linear: number, channel: number, a: number): number => {
    if (channel === 3) return Math.round(clamp01(a) * maxCode);
    const light = alpha ? linear : linear * a;
    if (mode === 'density') {
      const code10 = linearToPrintingDensity(light) * 2 ** (bits - 10);
      return Math.min(maxCode, Math.max(0, Math.round(code10)));
    }
    return Math.round(clamp01(linearToVideo(light, bits)) * maxCode);
  };
  // 32-bit cell packing (mode 5, left-justified): 10-bit samples
  // land one pixel per word, the canonical Cineon layout.
  const perCell = Math.floor(32 / bits);
  const samplesPerLine = width * channels;
  const cellsPerLine = Math.ceil(samplesPerLine / perCell);
  const headerSize = 2048;
  const out = Buffer.alloc(headerSize + cellsPerLine * 4 * height);
  out.set([0x80, 0x2a, 0x5f, 0xd7], 0);
  out.writeUInt32BE(headerSize, 4);
  out.writeUInt32BE(1024, 8);
  out.writeUInt32BE(1024, 12);
  out.writeUInt32BE(out.length, 20);
  out.write('V4.5', 24, 'ascii');
  out[192] = 0; // orientation: left-to-right, top-to-bottom
  out[193] = channels;
  designators.forEach((designator, index) => {
    const at = 196 + index * 28;
    out[at + 1] = designator;
    out[at + 2] = bits;
    out.writeUInt32BE(width, at + 4);
    out.writeUInt32BE(height, at + 8);
    out.writeFloatBE(0, at + 12);
    out.writeFloatBE(maxCode, at + 20);
  });
  // sRGB/BT.709 chromaticities: white, red, green, blue xy pairs.
  const pairs: Array<[number, number]> = [
    [0.3127, 0.329],
    [0.64, 0.33],
    [0.3, 0.6],
    [0.15, 0.06],
  ];
  pairs.forEach(([x, y], index) => {
    out.writeFloatBE(x, 420 + index * 8);
    out.writeFloatBE(y, 424 + index * 8);
  });
  out[680] = 0; // pixel interleave
  out[681] = 5; // 32-bit cell packing, left-justified
  out.writeUInt32BE(0xffffffff, 684); // end-of-line padding: undefined
  out.writeUInt32BE(0xffffffff, 688); // end-of-channel padding: undefined
  const topPad = 32 - perCell * bits;
  for (let y = 0; y < height; y++) {
    for (let cell = 0; cell < cellsPerLine; cell++) {
      let word = 0;
      for (let field = 0; field < perCell; field++) {
        const sample = cell * perCell + field;
        if (sample >= samplesPerLine) break;
        const x = Math.floor(sample / channels);
        const channel = sample % channels;
        const at = (y * width + x) * 4;
        const value = code(rgba[at + channel] ?? 0, channel, clamp01(rgba[at + 3] ?? 1));
        word |= value << (topPad + (perCell - 1 - field) * bits);
      }
      out.writeUInt32BE(word >>> 0, headerSize + (y * cellsPerLine + cell) * 4);
    }
  }
  return out;
}

/* ---------------- DPX ---------------- */

export function encodeDpx(
  width: number,
  height: number,
  rgba: Float32Array,
  options: LegacyWriteOptions = {},
): Buffer {
  checkPixels('DPX', width, height, rgba);
  const bits = options.bitDepth ?? 10;
  if (![8, 10, 12, 16, 32].includes(bits))
    throw new Error(`DPX write bit depth ${bits} is not written (8/10/12/16/32 are).`);
  const transferName = options.dpxTransfer ?? (bits === 32 ? 'linear' : 'density');
  if (bits === 32 && transferName === 'density')
    throw new Error('DPX 32-bit float write uses linear/sRGB/BT.709 transfer, not density.');
  const transfer = { density: 1, linear: 2, bt709: 6, srgb: 22 }[transferName];
  const alpha = options.alpha ?? true;
  const channels = alpha ? 4 : 3;
  const maxCode = 2 ** bits - 1;
  const encoded = (linear: number, channel: number, a: number): number => {
    if (channel === 3) return clamp01(a);
    const light = alpha ? linear : linear * a;
    switch (transferName) {
      case 'density':
        return (linearToPrintingDensity(light) * 2 ** (bits - 10)) / maxCode;
      case 'linear':
        return Number.isFinite(light) ? light : 0;
      case 'bt709':
        return clamp01(linearToVideo(light, bits));
      case 'srgb':
        return clamp01(linearToSrgbEncoded(light));
    }
  };
  const samplesPerLine = width * channels;
  const lineBytes =
    bits === 32
      ? samplesPerLine * 4
      : bits === 16
        ? samplesPerLine * 2
        : bits === 8
          ? samplesPerLine
          : Math.ceil(samplesPerLine / (bits === 10 ? 3 : 2)) * 4;
  const headerSize = 1664;
  const out = Buffer.alloc(headerSize + lineBytes * height);
  out.write('SDPX', 0, 'ascii');
  out.writeUInt32BE(headerSize, 4);
  out.write('V2.0', 8, 'ascii');
  out.writeUInt32BE(out.length, 16);
  out.writeUInt32BE(1, 20); // ditto key: same header as previous frame
  out.writeUInt32BE(1664, 24); // generic section size
  out.writeUInt32BE(384, 28); // industry section size
  out.writeUInt32BE(0xffffffff, 660); // encryption key: none
  out.writeUInt16BE(0, 768); // orientation
  out.writeUInt16BE(1, 770); // element count
  out.writeUInt32BE(width, 772);
  out.writeUInt32BE(height, 776);
  const at = 780;
  out.writeUInt32BE(0, at); // unsigned data
  out.writeUInt32BE(0xffffffff, at + 4); // reference low code: undefined
  out.writeUInt32BE(0x7f800000, at + 8); // reference low quantity: undefined
  out.writeUInt32BE(0xffffffff, at + 12); // reference high code: undefined
  out.writeUInt32BE(0x7f800000, at + 16); // reference high quantity: undefined
  out[at + 20] = alpha ? 51 : 50; // RGBA / RGB descriptor
  out[at + 21] = transfer;
  out[at + 22] = transferName === 'density' ? 1 : 6; // printing density / BT.709 primaries
  out[at + 23] = bits;
  out.writeUInt16BE(bits === 10 || bits === 12 ? 1 : 0, at + 24); // filled A / packed
  out.writeUInt16BE(0, at + 26); // no run-length encoding
  out.writeUInt32BE(headerSize, at + 28);
  for (let y = 0; y < height; y++) {
    const lineAt = headerSize + y * lineBytes;
    const sample = (index: number): number => {
      const x = Math.floor(index / channels);
      const channel = index % channels;
      const pixel = (y * width + x) * 4;
      return encoded(rgba[pixel + channel] ?? 0, channel, clamp01(rgba[pixel + 3] ?? 1));
    };
    if (bits === 32) {
      for (let i = 0; i < samplesPerLine; i++) out.writeFloatBE(sample(i), lineAt + i * 4);
    } else if (bits === 8 || bits === 16) {
      for (let i = 0; i < samplesPerLine; i++) {
        const value = Math.min(maxCode, Math.max(0, Math.round(sample(i) * maxCode)));
        if (bits === 8) out[lineAt + i] = value;
        else out.writeUInt16BE(value, lineAt + i * 2);
      }
    } else {
      // Filled method A: 10-bit samples at shifts 22/12/2, 12-bit
      // at 20/4, first sample in the high field.
      const perWord = bits === 10 ? 3 : 2;
      const shifts = bits === 10 ? [22, 12, 2] : [20, 4];
      for (let word = 0; word < Math.ceil(samplesPerLine / perWord); word++) {
        let packed = 0;
        for (let field = 0; field < perWord; field++) {
          const index = word * perWord + field;
          if (index >= samplesPerLine) break;
          const value = Math.min(maxCode, Math.max(0, Math.round(sample(index) * maxCode)));
          packed |= value << (shifts[field] ?? 0);
        }
        out.writeUInt32BE(packed >>> 0, lineAt + word * 4);
      }
    }
  }
  return out;
}

/* ---------------- PCX ---------------- */

export function encodePcx(
  width: number,
  height: number,
  rgba: Float32Array,
  options: LegacyWriteOptions = {},
): Buffer {
  checkPixels('PCX', width, height, rgba);
  checkU16Size('PCX', width, height);
  const alpha = options.alpha ?? true;
  const planes = alpha ? 4 : 3;
  const compression = options.compression ?? true;
  const pixels = encoded8(rgba, alpha);
  const bytesPerLine = width + (width % 2);
  const rows = Buffer.alloc(bytesPerLine * planes * height);
  for (let y = 0; y < height; y++)
    for (let plane = 0; plane < planes; plane++)
      for (let x = 0; x < width; x++)
        rows[(y * planes + plane) * bytesPerLine + x] = pixels[(y * width + x) * 4 + plane] ?? 0;
  const header = Buffer.alloc(128);
  header[0] = 0x0a;
  header[1] = 5; // version 3.0
  header[2] = compression ? 1 : 0;
  header[3] = 8; // bits per plane
  header.writeUInt16LE(width - 1, 8);
  header.writeUInt16LE(height - 1, 10);
  header.writeUInt16LE(72, 12); // horizontal DPI
  header.writeUInt16LE(72, 14); // vertical DPI
  header[64] = 0; // reserved
  header[65] = planes;
  header.writeUInt16LE(bytesPerLine, 66);
  header.writeUInt16LE(1, 68); // colour palette type: colour
  header.writeUInt16LE(width, 70);
  header.writeUInt16LE(height, 72);
  if (!compression) return Buffer.concat([header, rows]);
  const chunks: number[] = [];
  for (let i = 0; i < rows.length; ) {
    const value = rows[i] ?? 0;
    let run = 1;
    while (run < 63 && i + run < rows.length && rows[i + run] === value) run++;
    if (run > 1 || (value & 0xc0) === 0xc0) chunks.push(0xc0 | run, value);
    else chunks.push(value);
    i += run;
  }
  return Buffer.concat([header, Buffer.from(chunks)]);
}

/* ---------------- SGI ---------------- */

export function encodeSgi(
  width: number,
  height: number,
  rgba: Float32Array,
  options: LegacyWriteOptions = {},
): Buffer {
  checkPixels('SGI', width, height, rgba);
  checkU16Size('SGI', width, height);
  const bits = options.bitDepth ?? 8;
  if (bits !== 8 && bits !== 16)
    throw new Error(`SGI write bit depth ${bits} is not written (8/16 are).`);
  const alpha = options.alpha ?? true;
  const channels = alpha ? 4 : 3;
  const compression = options.compression ?? true;
  const maxCode = 2 ** bits - 1;
  // Channel planes in stored order: channel-major, bottom row first.
  const sample = (channel: number, x: number, storedY: number): number => {
    const at = ((height - 1 - storedY) * width + x) * 4;
    if (channel === 3) return Math.round(clamp01(rgba[at + 3] ?? 1) * maxCode);
    const light = (rgba[at + channel] ?? 0) * (alpha ? 1 : clamp01(rgba[at + 3] ?? 1));
    return Math.round(clamp01(linearToSrgbEncoded(light)) * maxCode);
  };
  const header = Buffer.alloc(512);
  header.writeUInt16BE(474, 0);
  header[2] = compression ? 1 : 0;
  header[3] = bits / 8;
  header.writeUInt16BE(3, 4); // dimension: multi-channel
  header.writeUInt16BE(width, 6);
  header.writeUInt16BE(height, 8);
  header.writeUInt16BE(channels, 10);
  header.writeUInt32BE(0, 12); // minimum pixel value
  header.writeUInt32BE(maxCode, 16); // maximum pixel value
  header.writeUInt32BE(0, 24); // colour map: normal
  const writeSample = (chunks: number[], value: number) => {
    if (bits === 8) chunks.push(value);
    else chunks.push((value >> 8) & 0xff, value & 0xff);
  };
  if (!compression) {
    const body: number[] = [];
    for (let channel = 0; channel < channels; channel++)
      for (let storedY = 0; storedY < height; storedY++)
        for (let x = 0; x < width; x++) writeSample(body, sample(channel, x, storedY));
    return Buffer.concat([header, Buffer.from(body)]);
  }
  const scanlines: Buffer[] = [];
  for (let channel = 0; channel < channels; channel++)
    for (let storedY = 0; storedY < height; storedY++) {
      const chunks: number[] = [];
      for (let x = 0; x < width; ) {
        const value = sample(channel, x, storedY);
        let run = 1;
        while (run < 127 && x + run < width && sample(channel, x + run, storedY) === value) run++;
        if (run >= 3) {
          writeSample(chunks, run); // replicate packet: count, high bit clear
          writeSample(chunks, value);
          x += run;
        } else {
          const start = x;
          x += run;
          while (x < width && x - start < 127) {
            const next = sample(channel, x, storedY);
            let nextRun = 1;
            while (
              nextRun < 3 &&
              x + nextRun < width &&
              sample(channel, x + nextRun, storedY) === next
            )
              nextRun++;
            if (nextRun >= 3) break;
            x += Math.min(nextRun, 127 - (x - start));
          }
          writeSample(chunks, 0x80 | (x - start)); // literal packet
          for (let i = start; i < x; i++) writeSample(chunks, sample(channel, i, storedY));
        }
      }
      writeSample(chunks, 0); // end-of-scanline packet
      scanlines.push(Buffer.from(chunks));
    }
  const entries = height * channels;
  const tables = Buffer.alloc(entries * 8);
  let cursor = 512 + entries * 8;
  scanlines.forEach((scanline, index) => {
    tables.writeUInt32BE(cursor, index * 4);
    tables.writeUInt32BE(scanline.length, entries * 4 + index * 4);
    cursor += scanline.length;
  });
  return Buffer.concat([header, tables, ...scanlines]);
}

/* ---------------- IFF ILBM ---------------- */

function byteRun1Encode(body: Uint8Array): Buffer {
  const chunks: number[] = [];
  for (let i = 0; i < body.length; ) {
    const value = body[i] ?? 0;
    let run = 1;
    while (run < 128 && i + run < body.length && body[i + run] === value) run++;
    if (run >= 3) {
      chunks.push(257 - run, value);
      i += run;
    } else {
      const start = i;
      i += run;
      while (i < body.length && i - start < 128) {
        const next = body[i] ?? 0;
        let nextRun = 1;
        while (nextRun < 3 && i + nextRun < body.length && body[i + nextRun] === next) nextRun++;
        if (nextRun >= 3) break;
        i += Math.min(nextRun, 128 - (i - start));
      }
      chunks.push(i - start - 1, ...body.subarray(start, i));
    }
  }
  return Buffer.from(chunks);
}

export function encodeIff(
  width: number,
  height: number,
  rgba: Float32Array,
  options: LegacyWriteOptions = {},
): Buffer {
  checkPixels('IFF', width, height, rgba);
  checkU16Size('IFF', width, height);
  const alpha = options.alpha ?? true;
  const planes = alpha ? 32 : 24;
  const compression = options.compression ?? true;
  const pixels = encoded8(rgba, alpha);
  const rowBytes = Math.ceil(width / 16) * 2;
  const body = new Uint8Array(rowBytes * height * planes);
  for (let y = 0; y < height; y++)
    for (let plane = 0; plane < planes; plane++) {
      const channel = Math.floor(plane / 8);
      const bit = plane % 8;
      for (let x = 0; x < width; x++)
        if (((pixels[(y * width + x) * 4 + channel] ?? 0) >> bit) & 1) {
          const at = (y * planes + plane) * rowBytes + Math.floor(x / 8);
          body[at] = (body[at] ?? 0) | (0x80 >> (x % 8));
        }
    }
  const chunk = (id: string, data: Buffer): Buffer => {
    const head = Buffer.alloc(8);
    head.write(id, 0, 'ascii');
    head.writeUInt32BE(data.length, 4);
    return Buffer.concat([head, data, data.length % 2 ? Buffer.from([0]) : Buffer.alloc(0)]);
  };
  const bmhd = Buffer.alloc(20);
  bmhd.writeUInt16BE(width, 0);
  bmhd.writeUInt16BE(height, 2);
  bmhd[8] = planes;
  bmhd[9] = 0; // masking: none (alpha rides in planes 24..31)
  bmhd[10] = compression ? 1 : 0;
  bmhd[14] = 10; // x aspect
  bmhd[15] = 11; // y aspect
  bmhd.writeUInt16BE(width, 16);
  bmhd.writeUInt16BE(height, 18);
  // ByteRun1 compresses each plane row separately (the ILBM
  // convention external readers expect), never across rows.
  const encodedBody = compression
    ? Buffer.concat(
        Array.from({ length: height * planes }, (_, row) =>
          byteRun1Encode(body.subarray(row * rowBytes, (row + 1) * rowBytes)),
        ),
      )
    : Buffer.from(body);
  const form = Buffer.concat([chunk('BMHD', bmhd), chunk('BODY', encodedBody)]);
  const head = Buffer.alloc(12);
  head.write('FORM', 0, 'ascii');
  head.writeUInt32BE(4 + form.length, 4);
  head.write('ILBM', 8, 'ascii');
  return Buffer.concat([head, form]);
}

/** Encode a legacy/film format by registry id from linear float RGBA. */
export function encodeLegacyFormat(
  format: LegacyFormatId,
  width: number,
  height: number,
  rgba: Float32Array,
  options: LegacyWriteOptions = {},
): Buffer {
  switch (format) {
    case 'cineon':
      return encodeCineon(width, height, rgba, options);
    case 'dpx':
      return encodeDpx(width, height, rgba, options);
    case 'pcx':
      return encodePcx(width, height, rgba, options);
    case 'sgi':
      return encodeSgi(width, height, rgba, options);
    case 'iff':
      return encodeIff(width, height, rgba, options);
  }
}
