/**
 * DPX (SMPTE ST 268) reader: both byte orders, 1/8/10/12/16-bit
 * integer and 16/32/64-bit float samples, packed and filled
 * (method A/B) datum layouts, run-length encoding, every
 * orientation, single/multi-element files (separate R/G/B/A or
 * Y + Cb/Cr elements combine, an alpha element merges over a
 * colour element), RGB/RGBA/ABGR/BGR-family and YCbCr descriptors
 * (4:4:4, 4:2:2, 4:2:0), reference low/high code scaling, and
 * transfer decoding — printing-density/log codes linearise with
 * the Kodak conversion, linear/sRGB/BT.709/BT.2020/gamma-2.6/PQ/
 * HLG decode to linear light, and known colorimetric primaries
 * convert to linear sRGB. ADX, ICtCp, composite-video, depth and
 * user-defined descriptors refuse by name. >8-bit, density, linear
 * and HDR-transfer sources land as a float master (see
 * `image-legacy-shared.ts`); plain 8-bit video/sRGB lands 8-bit.
 */
import { previewRgba } from './image-depth';
import { halfToFloat } from './image-exr';
import { type Chromaticities, convertPrimariesToSrgb, srgbToLinear } from './image-hdr';
import {
  checkLegacySize,
  hlgToLinear,
  type LegacyImage,
  legacy8,
  legacyMaster,
  orientPixels,
  pqToLinear,
  printingDensityToLinear,
  videoToLinear,
} from './image-legacy-shared';

type Role = 'r' | 'g' | 'b' | 'a' | 'y' | 'cb' | 'cr';

interface DpxElement {
  index: number;
  descriptor: number;
  transfer: number;
  colorimetry: number;
  bits: number;
  packing: number;
  encoding: number;
  offset: number;
  eolPadding: number;
  signed: boolean;
  lowCode: number | null;
  highCode: number | null;
  lowQuantity: number | null;
  highQuantity: number | null;
}

const TRANSFER_NAMES: Record<number, string> = {
  0: 'user-defined',
  1: 'printing density',
  2: 'linear',
  3: 'logarithmic',
  4: 'unspecified video',
  5: 'ST 274 video',
  6: 'BT.709',
  7: 'BT.601 (625)',
  8: 'BT.601 (525)',
  9: 'NTSC composite',
  10: 'PAL composite',
  11: 'Z linear',
  12: 'Z homogeneous',
  13: 'ADX',
  14: 'BT.2020',
  15: 'BT.2020 constant luminance',
  16: 'xvYCC',
  17: 'BT.2100 PQ',
  18: 'BT.2100 PQ ICtCp',
  19: 'BT.2100 HLG',
  20: 'BT.2100 HLG ICtCp',
  21: 'gamma 2.6',
  22: 'sRGB',
};

const PRIMARIES: Record<number, Chromaticities> = {
  5: [0.64, 0.33, 0.3, 0.6, 0.15, 0.06, 0.3127, 0.329], // ST 274 = BT.709
  6: [0.64, 0.33, 0.3, 0.6, 0.15, 0.06, 0.3127, 0.329], // BT.709 / sRGB
  7: [0.64, 0.33, 0.29, 0.6, 0.15, 0.06, 0.3127, 0.329], // BT.601 625 (EBU)
  8: [0.63, 0.34, 0.31, 0.595, 0.155, 0.07, 0.3127, 0.329], // BT.601 525 (SMPTE C)
  14: [0.708, 0.292, 0.17, 0.797, 0.131, 0.046, 0.3127, 0.329], // BT.2020
  15: [0.68, 0.32, 0.265, 0.69, 0.15, 0.06, 0.3127, 0.329], // P3 D65
  16: [0.68, 0.32, 0.265, 0.69, 0.15, 0.06, 0.314, 0.351], // P3 DCI white
  17: [0.68, 0.32, 0.265, 0.69, 0.15, 0.06, 0.32168, 0.33767], // P3 D60
  18: [0.7347, 0.2653, 0, 1, 0.0001, -0.077, 0.32168, 0.33767], // ACES AP0
};

function descriptorRoles(descriptor: number): Role[] | null {
  switch (descriptor) {
    case 1:
      return ['r'];
    case 2:
      return ['g'];
    case 3:
      return ['b'];
    case 4:
      return ['a'];
    case 6:
      return ['y'];
    case 50:
    case 56:
      return ['r', 'g', 'b'];
    case 51:
    case 57:
      return ['r', 'g', 'b', 'a'];
    case 52:
    case 58:
      return ['a', 'b', 'g', 'r'];
    case 53:
      return ['b', 'g', 'r'];
    case 54:
      return ['b', 'g', 'r', 'a'];
    case 55:
      return ['a', 'r', 'g', 'b'];
    case 102:
      return ['cb', 'y', 'cr'];
    case 103:
      return ['cb', 'y', 'cr', 'a'];
    default:
      return null;
  }
}

/** Datums per stored line and stored lines for an element. */
function elementShape(
  descriptor: number,
  width: number,
  height: number,
): { datumsPerLine: number; lines: number; groupDatums: number; groupPixels: number } {
  const even = (what: string) => {
    if (width % 2 !== 0)
      throw new Error(`DPX descriptor ${descriptor} (${what}) needs an even width, got ${width}.`);
  };
  switch (descriptor) {
    case 7: // Cb,Cr halved across, beside a Y element
      even('4:2:2 chroma');
      return { datumsPerLine: width, lines: height, groupDatums: 2, groupPixels: 2 };
    case 10:
    case 11: // Cb or Cr plane, halved across and down
      even('4:2:0 chroma');
      if (height % 2 !== 0)
        throw new Error(`DPX descriptor ${descriptor} (4:2:0 chroma) needs an even height.`);
      return { datumsPerLine: width / 2, lines: height / 2, groupDatums: 1, groupPixels: 2 };
    case 100: // Cb Y Cr Y
      even('4:2:2');
      return { datumsPerLine: width * 2, lines: height, groupDatums: 4, groupPixels: 2 };
    case 101: // Cb Y A Cr Y A
      even('4:2:2:4');
      return { datumsPerLine: width * 3, lines: height, groupDatums: 6, groupPixels: 2 };
    case 104: // C Y Y, C alternating Cb/Cr per line
      even('4:2:0');
      return { datumsPerLine: width * 1.5, lines: height, groupDatums: 3, groupPixels: 2 };
    case 105: // C Y A Y A
      even('4:2:0:4');
      return { datumsPerLine: width * 2.5, lines: height, groupDatums: 5, groupPixels: 2 };
    default: {
      const roles = descriptorRoles(descriptor);
      if (!roles)
        throw new Error(
          `DPX descriptor ${descriptor} is not read ` +
            '(user-defined, depth, composite-video and reserved descriptors remain).',
        );
      return {
        datumsPerLine: width * roles.length,
        lines: height,
        groupDatums: roles.length,
        groupPixels: 1,
      };
    }
  }
}

interface DatumReader {
  /** Raw codes of one stored line (no RLE), advancing the cursor. */
  line(count: number): Float64Array;
  /** Raw codes of one RLE stored line of `groups` pixel groups. */
  rleLine(groups: number, groupDatums: number): Float64Array;
}

function datumReader(
  view: Buffer,
  element: DpxElement,
  little: boolean,
  direction: number,
): DatumReader {
  const { bits, packing, eolPadding } = element;
  let cursor = element.offset;
  const u32 = (at: number) => (little ? view.readUInt32LE(at) : view.readUInt32BE(at));
  const need = (at: number, bytes: number, what: string) => {
    if (at < 0 || at + bytes > view.length)
      throw new Error(
        `DPX element ${element.index + 1} ${what} is truncated ` +
          `(needs ${bytes} bytes at offset ${at}, file is ${view.length}).`,
      );
  };
  const filledShifts = (): number[] | null => {
    if ((packing !== 1 && packing !== 2) || (bits !== 10 && bits !== 12)) return null;
    const shifts =
      bits === 10 ? (packing === 1 ? [22, 12, 2] : [20, 10, 0]) : packing === 1 ? [20, 4] : [16, 0];
    // V2.0HDR datum mapping direction 0 puts the first datum in the
    // low field; the established layout (direction 1 / pre-HDR)
    // puts the first component in the high field.
    return direction === 0 ? [...shifts].reverse() : shifts;
  };
  const readPacked = (at: number, count: number): Float64Array => {
    const out = new Float64Array(count);
    if (direction === 1 && element.packing === 0 && bits !== 8 && bits !== 16) {
      // MSB-first bit stream (V2.0HDR direction 1, packed).
      let bit = 0;
      for (let i = 0; i < count; i++) {
        let value = 0;
        for (let b = 0; b < bits; b++) {
          const byteAt = at + Math.floor(bit / 8);
          need(byteAt, 1, 'pixel data');
          value = (value << 1) | (((view[byteAt] ?? 0) >> (7 - (bit % 8))) & 1);
          bit++;
        }
        out[i] = value;
      }
      return out;
    }
    let word = 0;
    let wordBits = 0;
    let wordAt = at;
    for (let i = 0; i < count; i++) {
      let value = 0;
      let got = 0;
      while (got < bits) {
        if (wordBits === 0) {
          need(wordAt, 4, 'pixel data');
          word = u32(wordAt);
          wordAt += 4;
          wordBits = 32;
        }
        const take = Math.min(bits - got, wordBits);
        value |= ((word >>> (32 - wordBits)) & ((1 << take) - 1)) << got;
        wordBits -= take;
        got += take;
      }
      out[i] = value;
    }
    return out;
  };
  const lineBytes = (count: number): number => {
    const shifts = filledShifts();
    if (shifts) return Math.ceil(count / shifts.length) * 4;
    if (bits === 32) return count * 4;
    if (bits === 64) return count * 8;
    if (bits === 16 || bits === 253) return Math.ceil((count * 2) / 4) * 4;
    if (bits === 8) return Math.ceil(count / 4) * 4;
    return Math.ceil((count * bits) / 32) * 4;
  };
  return {
    line(count) {
      const at = cursor;
      const bytes = lineBytes(count);
      need(at, bytes, 'pixel data');
      cursor = at + bytes + eolPadding;
      const out = new Float64Array(count);
      const shifts = filledShifts();
      if (shifts) {
        const mask = (1 << bits) - 1;
        for (let i = 0; i < count; i++) {
          const word = u32(at + Math.floor(i / shifts.length) * 4);
          out[i] = (word >>> (shifts[i % shifts.length] ?? 0)) & mask;
        }
        return out;
      }
      if (bits === 8) {
        for (let i = 0; i < count; i++) out[i] = view[at + i] ?? 0;
        return out;
      }
      if (bits === 16 || bits === 253) {
        for (let i = 0; i < count; i++) {
          const raw = little ? view.readUInt16LE(at + i * 2) : view.readUInt16BE(at + i * 2);
          out[i] = bits === 253 ? halfToFloat(raw) : raw;
        }
        return out;
      }
      if (bits === 32) {
        for (let i = 0; i < count; i++)
          out[i] = little ? view.readFloatLE(at + i * 4) : view.readFloatBE(at + i * 4);
        return out;
      }
      if (bits === 64) {
        for (let i = 0; i < count; i++) {
          if (direction === 1) {
            const swapped = Buffer.alloc(8);
            view.copy(swapped, 0, at + i * 8 + 4, at + i * 8 + 8);
            view.copy(swapped, 4, at + i * 8, at + i * 8 + 4);
            out[i] = little ? swapped.readDoubleLE(0) : swapped.readDoubleBE(0);
          } else {
            out[i] = little ? view.readDoubleLE(at + i * 8) : view.readDoubleBE(at + i * 8);
          }
        }
        return out;
      }
      return readPacked(at, count);
    },
    rleLine(groups, groupDatums) {
      if (bits >= 32 || bits === 253)
        throw new Error(`DPX run-length encoding at ${bits}-bit depth is not read.`);
      const at = cursor;
      // Flag + pixel datums form one packed LSB-first datum stream;
      // the line then pads to a 32-bit word boundary.
      let bit = 0;
      const readDatum = (): number => {
        if (bits === 8 || bits === 16) {
          const byteAt = at + bit / 8;
          need(byteAt, bits / 8, 'run-length data');
          bit += bits;
          return bits === 8
            ? (view[byteAt] ?? 0)
            : little
              ? view.readUInt16LE(byteAt)
              : view.readUInt16BE(byteAt);
        }
        let value = 0;
        let got = 0;
        while (got < bits) {
          const wordAt = at + Math.floor(bit / 32) * 4;
          need(wordAt, 4, 'run-length data');
          const word = u32(wordAt);
          const offsetInWord = bit % 32;
          const take = Math.min(bits - got, 32 - offsetInWord);
          value |= ((word >>> offsetInWord) & ((1 << take) - 1)) << got;
          bit += take;
          got += take;
        }
        return value;
      };
      const out = new Float64Array(groups * groupDatums);
      let filled = 0;
      while (filled < groups) {
        const flag = readDatum();
        const run = (flag & 1) === 1;
        const declared = flag >> 1;
        const count = declared === 0 ? 1 : declared;
        if (run) {
          const pixel = Array.from({ length: groupDatums }, () => readDatum());
          const take = Math.min(count, groups - filled);
          for (let i = 0; i < take; i++) out.set(pixel, (filled + i) * groupDatums);
          filled += take;
          if (count > take) break; // a run past the line ends the line
        } else {
          for (let i = 0; i < count; i++) {
            const pixel = Array.from({ length: groupDatums }, () => readDatum());
            if (filled < groups) out.set(pixel, filled * groupDatums);
            filled++;
          }
        }
      }
      cursor = at + Math.ceil(bit / 32) * 4 + eolPadding;
      return out;
    },
  };
}

/** Normalise one raw code: density code10, centred chroma, or 0..1. */
function normalizeCode(element: DpxElement, code: number, role: Role): number {
  const { bits, transfer } = element;
  const isFloat = bits >= 32 || bits === 253;
  const unsigned = element.signed && !isFloat ? code + 2 ** (bits - 1) : code;
  if ((transfer === 1 || transfer === 3) && role !== 'a' && role !== 'cb' && role !== 'cr') {
    // Printing-density codes scale by bit depth from the 10-bit
    // scale; float values are fractions of the 10-bit range.
    if (isFloat) return code * 1023;
    return unsigned / 2 ** (bits - 10);
  }
  const { lowCode, highCode } = element;
  if (role === 'cb' || role === 'cr') {
    // Reference codes give the luminance range for YCbCr; narrow
    // range (low code above zero) means chroma sits at the usual
    // 128/224 (8-bit scale) centre and span.
    if (lowCode !== null && lowCode > 0 && !isFloat && bits >= 8) {
      const scale = 2 ** (bits - 8);
      return (unsigned - 128 * scale) / (224 * scale);
    }
    if (lowCode !== null && highCode !== null && highCode > lowCode)
      return (unsigned - (lowCode + highCode) / 2) / (highCode - lowCode);
    if (isFloat) return code - 0.5;
    if (transfer >= 4 && transfer <= 10 && bits >= 8) {
      // Narrow-range video chroma defaults (16..240 at 8 bits).
      const scale = 2 ** (bits - 8);
      return (unsigned - 128 * scale) / (224 * scale);
    }
    return unsigned / (2 ** bits - 1) - 0.5;
  }
  if (lowCode !== null && highCode !== null && highCode > lowCode) {
    const t = (unsigned - lowCode) / (highCode - lowCode);
    if (
      transfer === 2 &&
      element.lowQuantity !== null &&
      element.highQuantity !== null &&
      role !== 'a'
    )
      return element.lowQuantity + t * (element.highQuantity - element.lowQuantity);
    return t;
  }
  if (isFloat) return code;
  return unsigned / (2 ** bits - 1);
}

interface DecodedElement {
  element: DpxElement;
  planes: Partial<Record<Role, Float64Array>>;
}

function decodeElement(
  view: Buffer,
  element: DpxElement,
  width: number,
  height: number,
  little: boolean,
  direction: number,
): DecodedElement {
  const shape = elementShape(element.descriptor, width, height);
  const reader = datumReader(view, element, little, direction);
  const planes: Partial<Record<Role, Float64Array>> = {};
  const plane = (role: Role): Float64Array => {
    planes[role] ??= new Float64Array(width * height);
    return planes[role]!;
  };
  const put = (role: Role, x: number, y: number, code: number) => {
    plane(role)[y * width + x] = normalizeCode(element, code, role);
  };
  for (let line = 0; line < shape.lines; line++) {
    const datums =
      element.encoding === 1
        ? reader.rleLine(shape.datumsPerLine / shape.groupDatums, shape.groupDatums)
        : reader.line(shape.datumsPerLine);
    const d = element.descriptor;
    if (d === 7) {
      for (let x = 0; x < width; x += 2) {
        put('cb', x, line, datums[x] ?? 0);
        put('cb', x + 1, line, datums[x] ?? 0);
        put('cr', x, line, datums[x + 1] ?? 0);
        put('cr', x + 1, line, datums[x + 1] ?? 0);
      }
    } else if (d === 10 || d === 11) {
      const role: Role = d === 10 ? 'cb' : 'cr';
      for (let x = 0; x < width; x++) {
        const code = datums[Math.floor(x / 2)] ?? 0;
        put(role, x, line * 2, code);
        if (line * 2 + 1 < height) put(role, x, line * 2 + 1, code);
      }
    } else if (d === 100 || d === 101 || d === 104 || d === 105) {
      const group = shape.groupDatums;
      for (let x = 0; x < width; x += 2) {
        const at = (x / 2) * group;
        const chromaRole: Role = d === 104 || d === 105 ? (line % 2 === 0 ? 'cb' : 'cr') : 'cb';
        if (d === 100) {
          put('cb', x, line, datums[at] ?? 0);
          put('cb', x + 1, line, datums[at] ?? 0);
          put('y', x, line, datums[at + 1] ?? 0);
          put('cr', x, line, datums[at + 2] ?? 0);
          put('cr', x + 1, line, datums[at + 2] ?? 0);
          put('y', x + 1, line, datums[at + 3] ?? 0);
        } else if (d === 101) {
          put('cb', x, line, datums[at] ?? 0);
          put('cb', x + 1, line, datums[at] ?? 0);
          put('y', x, line, datums[at + 1] ?? 0);
          put('a', x, line, datums[at + 2] ?? 0);
          put('cr', x, line, datums[at + 3] ?? 0);
          put('cr', x + 1, line, datums[at + 3] ?? 0);
          put('y', x + 1, line, datums[at + 4] ?? 0);
          put('a', x + 1, line, datums[at + 5] ?? 0);
        } else if (d === 104) {
          put(chromaRole, x, line, datums[at] ?? 0);
          put(chromaRole, x + 1, line, datums[at] ?? 0);
          put('y', x, line, datums[at + 1] ?? 0);
          put('y', x + 1, line, datums[at + 2] ?? 0);
        } else {
          put(chromaRole, x, line, datums[at] ?? 0);
          put(chromaRole, x + 1, line, datums[at] ?? 0);
          put('y', x, line, datums[at + 1] ?? 0);
          put('a', x, line, datums[at + 2] ?? 0);
          put('y', x + 1, line, datums[at + 3] ?? 0);
          put('a', x + 1, line, datums[at + 4] ?? 0);
        }
      }
      // 4:2:0 chroma also covers the neighbouring line.
      if (d === 104 || d === 105) {
        const other = line % 2 === 0 ? line + 1 : line - 1;
        if (other >= 0 && other < height) {
          const role: Role = line % 2 === 0 ? 'cb' : 'cr';
          const source = plane(role);
          for (let x = 0; x < width; x++) source[other * width + x] = source[line * width + x] ?? 0;
        }
      }
    } else {
      const roles = descriptorRoles(d)!;
      for (let x = 0; x < width; x++)
        roles.forEach((role, i) => {
          put(role, x, line, datums[x * roles.length + i] ?? 0);
        });
    }
  }
  return { element, planes };
}

/** Encoded value to linear light under a DPX transfer characteristic. */
function transferToLinear(transfer: number, value: number, bits: number): number {
  switch (transfer) {
    case 1:
    case 3:
      return printingDensityToLinear(value); // value is a density code10
    case 2:
    case 11:
      return value;
    case 17:
      return pqToLinear(value);
    case 19:
      return hlgToLinear(value);
    case 21:
      return Math.sign(value) * Math.abs(value) ** 2.6;
    case 22:
      return srgbToLinear(value);
    case 13:
      throw new Error('DPX ADX (Academy density exchange) transfer is not read yet.');
    case 18:
    case 20:
      throw new Error(
        `DPX transfer ${transfer} (${TRANSFER_NAMES[transfer]}) is not read yet; ` +
          'ICtCp remains.',
      );
    case 9:
    case 10:
      throw new Error(
        `DPX transfer ${transfer} (${TRANSFER_NAMES[transfer]}) is composite video, not read.`,
      );
    case 12:
      throw new Error('DPX Z-homogeneous depth transfer is not read as a colour image.');
    case 0:
    case 4:
      // User-defined / unspecified video: no curve is named, so the
      // codes are read as sRGB-encoded (the rendered-frame default;
      // preview pixels then reproduce the stored codes).
      return srgbToLinear(value);
    default:
      // 5-8 video, 14-16 BT.2020/xvYCC: the BT.709 OETF family.
      return videoToLinear(value, bits);
  }
}

export function decodeDpx(bytes: Uint8Array): LegacyImage {
  const view = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = view.subarray(0, 4).toString('ascii');
  if (magic !== 'SDPX' && magic !== 'XPDS')
    throw new Error('Not a DPX file (bad magic; expected SDPX/XPDS).');
  const little = magic === 'XPDS';
  if (view.length < 1408) throw new Error(`DPX header is truncated (${view.length} bytes).`);
  const u16 = (at: number) => (little ? view.readUInt16LE(at) : view.readUInt16BE(at));
  const u32 = (at: number) => (little ? view.readUInt32LE(at) : view.readUInt32BE(at));
  const f32 = (at: number) => (little ? view.readFloatLE(at) : view.readFloatBE(at));
  const version = view.subarray(8, 16).toString('ascii').replace(/\0.*$/, '');
  // Datum mapping direction is a V2.0HDR field; pre-HDR files use
  // the established layouts (packed LSB-first, filled high field
  // first), which direction -1 selects in the datum reader.
  const direction = version.startsWith('V2.0HDR') ? (view[668] ?? 1) : -1;
  const encryptionKey = u32(660);
  if (encryptionKey !== 0xffffffff && encryptionKey !== 0)
    throw new Error('DPX image data is encrypted (encryption key set); not read.');
  const orientation = u16(768);
  if (orientation > 7) throw new Error(`DPX orientation ${orientation} is reserved, not read.`);
  const elementCount = u16(770);
  if (elementCount < 1 || elementCount > 8)
    throw new Error(`DPX element count ${elementCount} is outside 1..8.`);
  const width = u32(772);
  const height = u32(776);
  checkLegacySize('DPX', width, height);
  const fileDataOffset = u32(4);
  const elements: DpxElement[] = [];
  for (let index = 0; index < elementCount; index++) {
    const at = 780 + index * 72;
    const bits = view[at + 23] ?? 0;
    if (![1, 8, 10, 12, 16, 32, 64, 253].includes(bits))
      throw new Error(`DPX element ${index + 1} bit depth ${bits} is not read.`);
    const packing = u16(at + 24);
    if (packing > 2)
      throw new Error(`DPX element ${index + 1} packing ${packing} is reserved, not read.`);
    const encoding = u16(at + 26);
    if (encoding > 1)
      throw new Error(`DPX element ${index + 1} encoding ${encoding} is reserved, not read.`);
    const isFloat = bits >= 32 || bits === 253;
    const code = (offset: number): number | null => {
      if (u32(offset) === 0xffffffff) return null;
      return isFloat ? f32(offset) : u32(offset);
    };
    const quantity = (offset: number): number | null => {
      const value = f32(offset);
      return Number.isFinite(value) ? value : null;
    };
    const rawOffset = u32(at + 28);
    elements.push({
      index,
      descriptor: view[at + 20] ?? 0,
      transfer: view[at + 21] ?? 0,
      colorimetry: view[at + 22] ?? 0,
      bits,
      packing,
      encoding,
      offset: rawOffset === 0 || rawOffset === 0xffffffff ? fileDataOffset : rawOffset,
      eolPadding: u32(at + 32) === 0xffffffff ? 0 : u32(at + 32),
      signed: u32(at) === 1,
      lowCode: code(at + 4),
      highCode: code(at + 12),
      lowQuantity: quantity(at + 8),
      highQuantity: quantity(at + 16),
    });
  }
  const decoded = elements.map((element) =>
    decodeElement(view, element, width, height, little, direction),
  );
  const planes: Partial<Record<Role, Float64Array>> = {};
  const owner: Partial<Record<Role, DpxElement>> = {};
  for (const { element, planes: elementPlanes } of decoded)
    for (const [role, plane] of Object.entries(elementPlanes) as Array<[Role, Float64Array]>) {
      if (planes[role])
        throw new Error(`DPX carries the ${role} component in more than one element; not read.`);
      planes[role] = plane;
      owner[role] = element;
    }
  const colourElement = owner.r ?? owner.y ?? owner.g ?? owner.b ?? owner.a ?? elements[0]!;
  const transfer = colourElement.transfer;
  const density = transfer === 1 || transfer === 3;
  if (density && planes.cb)
    throw new Error('DPX printing-density YCbCr is not a defined combination; not read.');
  const pixels = width * height;
  const linear = new Float32Array(pixels * 4);
  const ycbcr = planes.y !== undefined && planes.cb !== undefined && planes.cr !== undefined;
  const coefficients =
    colourElement.colorimetry === 14
      ? { kr: 0.2627, kb: 0.0593 }
      : colourElement.colorimetry === 7 || colourElement.colorimetry === 8
        ? { kr: 0.299, kb: 0.114 }
        : { kr: 0.2126, kb: 0.0722 };
  const kg = 1 - coefficients.kr - coefficients.kb;
  for (let i = 0; i < pixels; i++) {
    let r: number;
    let g: number;
    let b: number;
    if (ycbcr) {
      const y = planes.y?.[i] ?? 0;
      const cb = planes.cb?.[i] ?? 0;
      const cr = planes.cr?.[i] ?? 0;
      r = y + 2 * (1 - coefficients.kr) * cr;
      b = y + 2 * (1 - coefficients.kb) * cb;
      g =
        y -
        ((2 * (1 - coefficients.kb) * coefficients.kb) / kg) * cb -
        ((2 * (1 - coefficients.kr) * coefficients.kr) / kg) * cr;
    } else if (planes.r || planes.g || planes.b) {
      r = planes.r?.[i] ?? 0;
      g = planes.g?.[i] ?? 0;
      b = planes.b?.[i] ?? 0;
    } else {
      const gray = planes.y?.[i] ?? planes.a?.[i] ?? 0;
      r = gray;
      g = gray;
      b = gray;
    }
    linear[i * 4] = transferToLinear(transfer, r, colourElement.bits);
    linear[i * 4 + 1] = transferToLinear(transfer, g, colourElement.bits);
    linear[i * 4 + 2] = transferToLinear(transfer, b, colourElement.bits);
    linear[i * 4 + 3] =
      planes.a && (planes.r || planes.y || planes.g || planes.b)
        ? Math.min(1, Math.max(0, planes.a[i] ?? 1))
        : 1;
  }
  const primaries = PRIMARIES[colourElement.colorimetry];
  const convertsPrimaries =
    primaries !== undefined && colourElement.colorimetry !== 5 && colourElement.colorimetry !== 6;
  if (primaries) convertPrimariesToSrgb(linear, primaries);
  const oriented = orientPixels(linear, width, height, orientation);
  const alphaBits = owner.a?.bits ?? 0;
  const hdrTransfer = transfer === 17 || transfer === 19;
  const floatSource = colourElement.bits >= 32 || colourElement.bits === 253;
  const needsMaster =
    colourElement.bits > 8 ||
    alphaBits > 8 ||
    density ||
    transfer === 2 ||
    transfer === 21 ||
    hdrTransfer ||
    convertsPrimaries ||
    floatSource;
  const transferName = TRANSFER_NAMES[transfer] ?? `transfer ${transfer}`;
  const note =
    `DPX ${version || 'V1.0'} ${little ? 'little' : 'big'}-endian, ` +
    `${elementCount} element${elementCount === 1 ? '' : 's'}, descriptor ` +
    `${colourElement.descriptor}, ${colourElement.bits}-bit, ${transferName}` +
    (colourElement.encoding === 1 ? ', run-length' : '') +
    (density ? ' linearised (black 95, white 685)' : '') +
    (hdrTransfer ? ' (PQ 100 nits = 1.0 / HLG scene-linear)' : '') +
    (needsMaster ? '; float master preserved' : '; 8-bit') +
    '.';
  if (needsMaster)
    return legacyMaster(
      'dpx',
      oriented.width,
      oriented.height,
      oriented.pixels,
      floatSource || hdrTransfer ? 32 : 16,
      colourElement.bits === 253 ? 16 : colourElement.bits,
      note,
    );
  // 8-bit: exact bytes for sRGB/unspecified RGB, preview encoding
  // of the linearised pixels for video-transfer/YCbCr sources.
  const exact =
    !ycbcr &&
    (transfer === 22 || transfer === 4 || transfer === 0) &&
    (planes.r !== undefined || planes.y !== undefined);
  if (!exact)
    return legacy8(
      'dpx',
      oriented.width,
      oriented.height,
      new Uint8Array(previewRgba(oriented.pixels)),
      colourElement.bits,
      note,
    );
  const data = new Uint8Array(pixels * 4);
  for (let i = 0; i < pixels; i++) {
    const gray = planes.y?.[i] ?? 0;
    data[i * 4] = Math.round(Math.min(1, Math.max(0, planes.r?.[i] ?? gray)) * 255);
    data[i * 4 + 1] = Math.round(Math.min(1, Math.max(0, planes.g?.[i] ?? gray)) * 255);
    data[i * 4 + 2] = Math.round(Math.min(1, Math.max(0, planes.b?.[i] ?? gray)) * 255);
    data[i * 4 + 3] = planes.a ? Math.round(Math.min(1, Math.max(0, planes.a[i] ?? 1)) * 255) : 255;
  }
  const orientedData = orientPixels(data, width, height, orientation);
  return legacy8('dpx', orientedData.width, orientedData.height, orientedData.pixels, 8, note);
}
