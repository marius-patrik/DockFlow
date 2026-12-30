/**
 * PCX, SGI RGB and IFF ILBM readers.
 *
 * PCX: raw and RLE scanlines, 1/2/4/8 bits per plane, monochrome,
 * 16-colour planar, indexed (header palette and the 256-colour
 * trailer palette), greyscale, 24-bit RGB and 32-bit RGBA planes.
 * SGI: verbatim and RLE storage, 8/16-bit samples, grey, grey+alpha,
 * RGB and RGBA, bottom-to-top scanlines; 16-bit lands as a float
 * master at full precision. IFF: ILBM/PBM/ACBM forms, planar and
 * chunky indexed images, ByteRun1 compression, mask plane and
 * transparent-colour masking, Extra Half-Brite, HAM6/HAM8, and
 * 24/32-plane direct colour. RGB8/RGBN/DEEP forms, SGI colour-map
 * modes and PCX planes outside 1/3/4 refuse by name.
 */
import { srgbToLinear } from './image-hdr';
import { checkLegacySize, type LegacyImage, legacy8, legacyMaster } from './image-legacy-shared';

/* ---------------- PCX ---------------- */

export function decodePcx(bytes: Uint8Array): LegacyImage {
  const view = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.length < 128 || view[0] !== 0x0a)
    throw new Error('Not a PCX file (bad manufacturer byte; expected 0x0A).');
  const version = view[1] ?? 0;
  if (![0, 2, 3, 4, 5].includes(version)) throw new Error(`PCX version ${version} is not read.`);
  const encoding = view[2] ?? 0;
  if (encoding > 1) throw new Error(`PCX encoding ${encoding} is not read.`);
  const bitsPerPlane = view[3] ?? 0;
  if (![1, 2, 4, 8].includes(bitsPerPlane))
    throw new Error(`PCX bits per plane ${bitsPerPlane} is not read.`);
  const u16 = (at: number) => view.readUInt16LE(at);
  const width = u16(8) - u16(4) + 1;
  const height = u16(10) - u16(6) + 1;
  checkLegacySize('PCX', width, height);
  const planes = view[65] ?? 0;
  if (![1, 3, 4].includes(planes)) throw new Error(`PCX plane count ${planes} is not read.`);
  const bytesPerLine = u16(66) || Math.ceil((width * bitsPerPlane) / 8);
  const rowBytes = bytesPerLine * planes;
  if (bytesPerLine < Math.ceil((width * bitsPerPlane) / 8))
    throw new Error(
      `PCX bytes per line ${bytesPerLine} cannot hold ${width} pixels at ${bitsPerPlane} bits.`,
    );
  const rows = new Uint8Array(rowBytes * height);
  if (encoding === 0) {
    if (128 + rows.length > view.length)
      throw new Error('PCX pixel data is truncated (raw scanlines).');
    rows.set(view.subarray(128, 128 + rows.length));
  } else {
    let at = 128;
    let filled = 0;
    while (filled < rows.length) {
      if (at >= view.length) throw new Error('PCX RLE data is truncated.');
      const marker = view[at++] ?? 0;
      if ((marker & 0xc0) === 0xc0) {
        const count = marker & 0x3f;
        if (at >= view.length) throw new Error('PCX RLE run is truncated.');
        const value = view[at++] ?? 0;
        if (filled + count > rows.length) throw new Error('PCX RLE run overruns the image data.');
        rows.fill(value, filled, filled + count);
        filled += count;
      } else {
        rows[filled++] = marker;
      }
    }
  }
  const sample = (plane: number, x: number, y: number): number => {
    const row = rows.subarray(y * rowBytes + plane * bytesPerLine, (y + 1) * rowBytes);
    if (bitsPerPlane === 8) return row[x] ?? 0;
    const bit = x * bitsPerPlane;
    const byte = row[Math.floor(bit / 8)] ?? 0;
    const shift = 8 - bitsPerPlane - (bit % 8);
    return (byte >> shift) & ((1 << bitsPerPlane) - 1);
  };
  const headerPalette: Array<[number, number, number]> = Array.from({ length: 16 }, (_, i) => [
    view[16 + i * 3] ?? 0,
    view[17 + i * 3] ?? 0,
    view[18 + i * 3] ?? 0,
  ]);
  const trailerPalette =
    planes === 1 && bitsPerPlane === 8 && view.length >= 769 && view[view.length - 769] === 0x0c
      ? Array.from({ length: 256 }, (_, i) => {
          const at = view.length - 768 + i * 3;
          return [view[at] ?? 0, view[at + 1] ?? 0, view[at + 2] ?? 0] as [number, number, number];
        })
      : null;
  const data = new Uint8Array(width * height * 4);
  const scale = (value: number) => Math.round((value * 255) / (2 ** bitsPerPlane - 1));
  let kind: string;
  if (planes === 1) {
    const palette =
      trailerPalette ??
      (bitsPerPlane < 8 && headerPalette.some((entry) => entry.some((value) => value !== 0))
        ? headerPalette
        : null);
    kind = trailerPalette
      ? 'indexed (256-colour trailer palette)'
      : palette
        ? `indexed (${2 ** bitsPerPlane}-colour header palette)`
        : bitsPerPlane === 1
          ? 'monochrome'
          : 'greyscale';
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const index = sample(0, x, y);
        const at = (y * width + x) * 4;
        if (palette) {
          const [r, g, b] = palette[index] ?? [0, 0, 0];
          data.set([r, g, b, 255], at);
        } else {
          const gray = scale(index);
          data.set([gray, gray, gray, 255], at);
        }
      }
  } else if (planes === 4 && bitsPerPlane === 1) {
    kind = '16-colour planar';
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const index =
          sample(0, x, y) |
          (sample(1, x, y) << 1) |
          (sample(2, x, y) << 2) |
          (sample(3, x, y) << 3);
        const [r, g, b] = headerPalette[index] ?? [0, 0, 0];
        data.set([r, g, b, 255], (y * width + x) * 4);
      }
  } else {
    kind = planes === 4 ? 'RGBA planes' : 'RGB planes';
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const at = (y * width + x) * 4;
        data[at] = scale(sample(0, x, y));
        data[at + 1] = scale(sample(1, x, y));
        data[at + 2] = scale(sample(2, x, y));
        data[at + 3] = planes === 4 ? scale(sample(3, x, y)) : 255;
      }
  }
  return legacy8(
    'pcx',
    width,
    height,
    data,
    bitsPerPlane,
    `PCX version ${version}, ${kind}, ${bitsPerPlane} bits per plane, ` +
      `${encoding === 1 ? 'RLE' : 'raw'} scanlines; 8-bit.`,
  );
}

/* ---------------- SGI ---------------- */

export function decodeSgi(bytes: Uint8Array): LegacyImage {
  const view = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.length < 512 || view.readUInt16BE(0) !== 474)
    throw new Error('Not an SGI image (bad magic; expected 474).');
  const storage = view[2] ?? 0;
  if (storage > 1) throw new Error(`SGI storage ${storage} is not read.`);
  const bytesPerChannel = view[3] ?? 0;
  if (bytesPerChannel !== 1 && bytesPerChannel !== 2)
    throw new Error(`SGI bytes per channel ${bytesPerChannel} is not read.`);
  const dimension = view.readUInt16BE(4);
  if (dimension < 1 || dimension > 3) throw new Error(`SGI dimension ${dimension} is not read.`);
  const width = view.readUInt16BE(6);
  const height = dimension >= 2 ? view.readUInt16BE(8) : 1;
  const channels = dimension === 3 ? view.readUInt16BE(10) : 1;
  checkLegacySize('SGI', width, height);
  if (channels < 1 || channels > 4)
    throw new Error(`SGI channel count ${channels} is not read (1..4 are).`);
  const colormap = view.readUInt32BE(24);
  if (colormap !== 0)
    throw new Error(`SGI colour-map mode ${colormap} is not read (normal RGB/grey only).`);
  // Channel planes in display order, rows top-to-bottom; the file
  // stores scanlines bottom-to-top.
  const planes = Array.from({ length: channels }, () => new Uint32Array(width * height));
  const readSample = (at: number): number =>
    bytesPerChannel === 1 ? (view[at] ?? 0) : view.readUInt16BE(at);
  if (storage === 0) {
    const rowBytes = width * bytesPerChannel;
    const needed = 512 + rowBytes * height * channels;
    if (needed > view.length)
      throw new Error(
        `SGI verbatim data is truncated (needs ${needed} bytes, file is ${view.length}).`,
      );
    for (let channel = 0; channel < channels; channel++)
      for (let storedY = 0; storedY < height; storedY++) {
        const y = height - 1 - storedY;
        const at = 512 + (channel * height + storedY) * rowBytes;
        for (let x = 0; x < width; x++)
          planes[channel]![y * width + x] = readSample(at + x * bytesPerChannel);
      }
  } else {
    const tableEntries = height * channels;
    if (512 + tableEntries * 8 > view.length)
      throw new Error('SGI RLE offset/length tables are truncated.');
    for (let channel = 0; channel < channels; channel++)
      for (let storedY = 0; storedY < height; storedY++) {
        const entry = storedY + channel * height;
        const start = view.readUInt32BE(512 + entry * 4);
        const length = view.readUInt32BE(512 + tableEntries * 4 + entry * 4);
        if (start + length > view.length)
          throw new Error(`SGI RLE scanline ${entry} lies outside the file.`);
        const y = height - 1 - storedY;
        let at = start;
        let x = 0;
        while (x < width) {
          if (at + bytesPerChannel > start + length)
            throw new Error(`SGI RLE scanline ${entry} is truncated.`);
          const packet = readSample(at);
          at += bytesPerChannel;
          const count = packet & 0x7f;
          if (count === 0) break;
          if (x + count > width)
            throw new Error(`SGI RLE scanline ${entry} overruns the row width.`);
          if ((packet & 0x80) !== 0) {
            for (let i = 0; i < count; i++) {
              if (at + bytesPerChannel > start + length)
                throw new Error(`SGI RLE scanline ${entry} literal is truncated.`);
              planes[channel]![y * width + x++] = readSample(at);
              at += bytesPerChannel;
            }
          } else {
            if (at + bytesPerChannel > start + length)
              throw new Error(`SGI RLE scanline ${entry} run is truncated.`);
            const value = readSample(at);
            at += bytesPerChannel;
            for (let i = 0; i < count; i++) planes[channel]![y * width + x++] = value;
          }
        }
        if (x < width)
          throw new Error(`SGI RLE scanline ${entry} ended after ${x} of ${width} pixels.`);
      }
  }
  const kind = ['grey', 'grey+alpha', 'RGB', 'RGBA'][channels - 1]!;
  const note =
    `SGI ${kind}, ${bytesPerChannel * 8}-bit, ${storage === 1 ? 'RLE' : 'verbatim'} storage` +
    (bytesPerChannel === 2 ? '; 16-bit float master preserved.' : '; 8-bit.');
  if (bytesPerChannel === 2) {
    const linear = new Float32Array(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      const sample = (channel: number) => (planes[channel]?.[i] ?? 0) / 65535;
      if (channels <= 2) {
        const gray = srgbToLinear(sample(0));
        linear.set([gray, gray, gray, channels === 2 ? sample(1) : 1], i * 4);
      } else {
        linear.set(
          [
            srgbToLinear(sample(0)),
            srgbToLinear(sample(1)),
            srgbToLinear(sample(2)),
            channels === 4 ? sample(3) : 1,
          ],
          i * 4,
        );
      }
    }
    return legacyMaster('sgi', width, height, linear, 16, 16, note);
  }
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const sample = (channel: number) => planes[channel]?.[i] ?? 0;
    if (channels <= 2) {
      const gray = sample(0);
      data.set([gray, gray, gray, channels === 2 ? sample(1) : 255], i * 4);
    } else {
      data.set([sample(0), sample(1), sample(2), channels === 4 ? sample(3) : 255], i * 4);
    }
  }
  return legacy8('sgi', width, height, data, 8, note);
}

/* ---------------- IFF ILBM ---------------- */

function byteRun1Decode(body: Uint8Array, expected: number): Uint8Array {
  const out = new Uint8Array(expected);
  let at = 0;
  let filled = 0;
  while (filled < expected) {
    if (at >= body.length)
      throw new Error(`IFF ByteRun1 data is truncated (${filled} of ${expected} bytes decoded).`);
    const control = body[at++] ?? 0;
    if (control === 128) continue;
    if (control < 128) {
      const count = control + 1;
      if (at + count > body.length || filled + count > expected)
        throw new Error('IFF ByteRun1 literal run overruns the image data.');
      out.set(body.subarray(at, at + count), filled);
      at += count;
      filled += count;
    } else {
      const count = 257 - control;
      if (at >= body.length || filled + count > expected)
        throw new Error('IFF ByteRun1 replicate run overruns the image data.');
      out.fill(body[at++] ?? 0, filled, filled + count);
      filled += count;
    }
  }
  return out;
}

export function decodeIff(bytes: Uint8Array): LegacyImage {
  const view = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.length < 12 || view.subarray(0, 4).toString('ascii') !== 'FORM')
    throw new Error('Not an IFF file (bad FORM magic).');
  const formType = view.subarray(8, 12).toString('ascii');
  if (!['ILBM', 'PBM ', 'ACBM'].includes(formType))
    throw new Error(
      `IFF form ${JSON.stringify(formType)} is not read ` +
        '(ILBM, PBM and ACBM are; RGB8/RGBN/DEEP remain).',
    );
  const formEnd = Math.min(view.length, 8 + view.readUInt32BE(4));
  let header: {
    width: number;
    height: number;
    planes: number;
    masking: number;
    compression: number;
    transparentColor: number;
  } | null = null;
  let palette: Array<[number, number, number]> = [];
  let camg = 0;
  let body: Uint8Array | null = null;
  let abit: Uint8Array | null = null;
  for (let at = 12; at + 8 <= formEnd; ) {
    const id = view.subarray(at, at + 4).toString('ascii');
    const size = view.readUInt32BE(at + 4);
    const start = at + 8;
    if (start + size > view.length)
      throw new Error(`IFF chunk ${id} declares ${size} bytes outside the file.`);
    const chunk = view.subarray(start, start + size);
    if (id === 'BMHD') {
      if (size < 20) throw new Error(`IFF BMHD chunk is ${size} bytes, expected 20.`);
      header = {
        width: chunk.readUInt16BE(0),
        height: chunk.readUInt16BE(2),
        planes: chunk[8] ?? 0,
        masking: chunk[9] ?? 0,
        compression: chunk[10] ?? 0,
        transparentColor: chunk.readUInt16BE(12),
      };
    } else if (id === 'CMAP') {
      palette = Array.from({ length: Math.floor(size / 3) }, (_, i) => [
        chunk[i * 3] ?? 0,
        chunk[i * 3 + 1] ?? 0,
        chunk[i * 3 + 2] ?? 0,
      ]);
    } else if (id === 'CAMG' && size >= 4) {
      camg = chunk.readUInt32BE(0);
    } else if (id === 'BODY') {
      if (body) throw new Error('IFF carries more than one BODY chunk (animation); not read.');
      body = new Uint8Array(chunk);
    } else if (id === 'ABIT') {
      abit = new Uint8Array(chunk);
    }
    at = start + size + (size % 2);
  }
  if (!header) throw new Error('IFF file has no BMHD chunk.');
  const { width, height, planes, masking, compression, transparentColor } = header;
  checkLegacySize('IFF', width, height);
  if (compression > 1) throw new Error(`IFF compression ${compression} is not read.`);
  if (masking > 3) throw new Error(`IFF masking ${masking} is not read.`);
  const direct = planes === 24 || planes === 32;
  if (!direct && (planes < 1 || planes > 8))
    throw new Error(
      `IFF plane count ${planes} is not read (1..8 indexed/HAM/EHB, 24/32 direct are).`,
    );
  const hasMaskPlane = masking === 1 || masking === 3;
  const chunky = formType === 'PBM ';
  const rowBytes = chunky ? width : Math.ceil(width / 16) * 2;
  // PBM chunky stores one byte per pixel whatever the plane count
  // (the depth marker); planar forms store a row per plane.
  const planeRows = (chunky ? 1 : planes) + (hasMaskPlane ? 1 : 0);
  const rowsPerImage = height * planeRows;
  const expected = rowBytes * rowsPerImage;
  let pixels: Uint8Array;
  if (formType === 'ACBM') {
    if (!abit) throw new Error('IFF ACBM file has no ABIT chunk.');
    // ABIT stores whole planes contiguously, mask plane last.
    const raw = compression === 1 ? byteRun1Decode(abit, expected) : abit;
    if (raw.length < expected) throw new Error('IFF ABIT data is truncated.');
    pixels = new Uint8Array(expected);
    for (let plane = 0; plane < planeRows; plane++)
      for (let y = 0; y < height; y++)
        pixels.set(
          raw.subarray((plane * height + y) * rowBytes, (plane * height + y + 1) * rowBytes),
          (y * planeRows + plane) * rowBytes,
        );
  } else {
    if (!body) throw new Error('IFF file has no BODY chunk.');
    pixels = compression === 1 ? byteRun1Decode(body, expected) : body;
    if (pixels.length < expected)
      throw new Error(`IFF BODY data is truncated (${pixels.length} of ${expected} bytes).`);
  }
  const planeBit = (plane: number, x: number, y: number): number => {
    const rowAt = (y * planeRows + plane) * rowBytes;
    return ((pixels[rowAt + Math.floor(x / 8)] ?? 0) >> (7 - (x % 8))) & 1;
  };
  const indexAt = (x: number, y: number): number => {
    if (chunky) return pixels[y * planeRows * rowBytes + x] ?? 0;
    let index = 0;
    for (let plane = 0; plane < planes; plane++) index |= planeBit(plane, x, y) << plane;
    return index;
  };
  const maskAlpha = (x: number, y: number, index: number): number => {
    if (hasMaskPlane) {
      if (chunky) {
        const at = (y * planeRows + 1) * rowBytes + x;
        return (pixels[at] ?? 0) !== 0 ? 255 : 0;
      }
      return planeBit(planes, x, y) === 1 ? 255 : 0;
    }
    if (masking === 2 && index === transparentColor) return 0;
    return 255;
  };
  const paletteEntry = (index: number): [number, number, number] => {
    if (palette[index]) return palette[index]!;
    if (palette.length === 0) {
      const gray = Math.round((index * 255) / Math.max(1, 2 ** planes - 1));
      return [gray, gray, gray];
    }
    return [0, 0, 0];
  };
  const ham = (camg & 0x0800) !== 0 && (planes === 6 || planes === 8);
  const ehb = (camg & 0x0080) !== 0 && planes === 6 && !ham;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    let hold: [number, number, number] = paletteEntry(0);
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4;
      if (direct) {
        const channels = planes / 8;
        for (let channel = 0; channel < channels; channel++) {
          let value = 0;
          for (let bit = 0; bit < 8; bit++) value |= planeBit(channel * 8 + bit, x, y) << bit;
          data[at + channel] = value;
        }
        if (channels === 3) data[at + 3] = hasMaskPlane ? maskAlpha(x, y, 0) : 255;
        else if (hasMaskPlane) data[at + 3] = Math.min(data[at + 3] ?? 255, maskAlpha(x, y, 0));
        continue;
      }
      const index = indexAt(x, y);
      let rgb: [number, number, number];
      if (ham) {
        const dataBits = planes - 2;
        const control = index >> dataBits;
        const value = index & ((1 << dataBits) - 1);
        const scaled = dataBits === 4 ? value * 17 : (value << 2) | (value >> 4);
        if (control === 0) rgb = paletteEntry(value);
        else if (control === 1) rgb = [hold[0], hold[1], scaled];
        else if (control === 2) rgb = [scaled, hold[1], hold[2]];
        else rgb = [hold[0], scaled, hold[2]];
        hold = rgb;
      } else if (ehb && index >= 32) {
        const [r, g, b] = paletteEntry(index - 32);
        rgb = [Math.floor(r / 2), Math.floor(g / 2), Math.floor(b / 2)];
      } else {
        rgb = paletteEntry(index);
      }
      data.set([rgb[0], rgb[1], rgb[2], maskAlpha(x, y, index)], at);
    }
  }
  const kind = direct
    ? `${planes}-plane direct colour`
    : ham
      ? `HAM${planes}`
      : ehb
        ? 'Extra Half-Brite'
        : `${planes}-plane indexed`;
  return legacy8(
    'iff',
    width,
    height,
    data,
    direct ? 8 : planes,
    `IFF ${formType.trim()} ${kind}, ${compression === 1 ? 'ByteRun1' : 'raw'} BODY` +
      (hasMaskPlane ? ', mask plane' : masking === 2 ? ', transparent colour' : '') +
      '; 8-bit.',
  );
}
