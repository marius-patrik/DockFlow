/**
 * Kodak Cineon reader (the DPX predecessor): both byte orders,
 * grey / printing-density RGB / Rec.709 RGB channels at 8/10/12/16
 * bits (other depths 1..16 through the same sample reader), pixel,
 * line and channel interleave, tight MSB-first packing and
 * 8/16/32-bit cell packing (left- or right-justified, with or
 * without the pack-across-pixels flag), end-of-line/channel
 * padding, and every orientation. Printing-density codes
 * linearise with the Kodak conversion (black 95, white 685) into a
 * float master; Rec.709 channels decode through the video OETF
 * and header chromaticities, when present, convert to linear
 * sRGB. A negative image-sense flag is reported, not inverted —
 * the density conversion already yields scene-linear light.
 */
import { previewRgba } from './image-depth';
import { type Chromaticities, convertPrimariesToSrgb, srgbToLinear } from './image-hdr';
import {
  checkLegacySize,
  type LegacyImage,
  legacy8,
  legacyMaster,
  orientPixels,
  printingDensityToLinear,
  videoToLinear,
} from './image-legacy-shared';

interface CineonChannel {
  designator: number;
  bits: number;
  width: number;
  height: number;
  minData: number;
  maxData: number;
}

export function decodeCineon(bytes: Uint8Array): LegacyImage {
  const view = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.length < 1024)
    throw new Error(`Cineon header is truncated (${view.length} bytes, needs 1024).`);
  const magic = view.subarray(0, 4);
  const bigEndian =
    magic[0] === 0x80 && magic[1] === 0x2a && magic[2] === 0x5f && magic[3] === 0xd7;
  const littleEndian =
    magic[0] === 0xd7 && magic[1] === 0x5f && magic[2] === 0x2a && magic[3] === 0x80;
  if (!bigEndian && !littleEndian)
    throw new Error('Not a Cineon file (bad magic; expected 802A5FD7).');
  const little = littleEndian;
  const u32 = (at: number) => (little ? view.readUInt32LE(at) : view.readUInt32BE(at));
  const f32 = (at: number) => (little ? view.readFloatLE(at) : view.readFloatBE(at));
  const imageOffset = u32(4);
  if (imageOffset < 1024 || imageOffset > view.length)
    throw new Error(
      `Cineon image data offset ${imageOffset} is outside the file (${view.length} bytes).`,
    );
  const orientation = view[192] ?? 0;
  if (orientation > 7) throw new Error(`Cineon orientation ${orientation} is not read.`);
  const channelCount = view[193] ?? 0;
  if (channelCount < 1 || channelCount > 8)
    throw new Error(`Cineon channel count ${channelCount} is outside 1..8.`);
  const channels: CineonChannel[] = [];
  for (let index = 0; index < channelCount; index++) {
    const at = 196 + index * 28;
    const metric = view[at] ?? 0;
    if (metric !== 0)
      throw new Error(`Cineon channel ${index + 1} metric ${metric} is not the universal metric.`);
    channels.push({
      designator: view[at + 1] ?? 0,
      bits: view[at + 2] ?? 0,
      width: u32(at + 4),
      height: u32(at + 8),
      minData: f32(at + 12),
      maxData: f32(at + 20),
    });
  }
  const first = channels[0]!;
  const { width, height, bits } = first;
  checkLegacySize('Cineon', width, height);
  if (bits < 1 || bits > 16) throw new Error(`Cineon bits per sample ${bits} is not read.`);
  for (const channel of channels) {
    if (channel.width !== width || channel.height !== height)
      throw new Error(
        'Cineon channels with differing dimensions (subsampled channels) are not read.',
      );
    if (channel.bits !== bits)
      throw new Error('Cineon channels with differing bit depths are not read.');
  }
  const designators = channels.map((channel) => channel.designator);
  const density = designators.length === 3 && designators.every((d, i) => d === i + 1);
  const rec709 = designators.length === 3 && designators.every((d, i) => d === i + 4);
  const grey = designators.length === 1 && designators[0] === 0;
  const rgba709 = designators.length === 4 && designators.slice(0, 3).every((d, i) => d === i + 4);
  if (!density && !rec709 && !grey && !rgba709)
    throw new Error(
      `Cineon channel designators [${designators.join(', ')}] are not read ` +
        '(grey, printing-density RGB and Rec.709 RGB(A) are).',
    );
  const interleave = view[680] ?? 0;
  if (interleave > 2) throw new Error(`Cineon interleave ${interleave} is not read.`);
  const packing = view[681] ?? 0;
  const signed = (view[682] ?? 0) === 1;
  const negative = (view[683] ?? 0) === 1;
  const eolPadding = u32(684) === 0xffffffff ? 0 : u32(684);
  const eocPadding = u32(688) === 0xffffffff ? 0 : u32(688);

  // Sample stream in storage order, grouped into stored lines:
  // pixel interleave stores a line of pixels, line interleave a
  // channel row per unit, channel interleave whole channels.
  const samples = new Float64Array(width * height * channelCount);
  const putSample = (channel: number, x: number, y: number, code: number) => {
    samples[(y * width + x) * channelCount + channel] = signed ? code + 2 ** (bits - 1) : code;
  };
  let cursor = imageOffset;
  const readUnit = (count: number): Float64Array => {
    const out = new Float64Array(count);
    const packAcross = (packing & 0x80) !== 0;
    const mode = packing & 0x7f;
    if (mode === 0) {
      // Tight MSB-first bit stream; the unit pads to a byte.
      let bit = 0;
      for (let i = 0; i < count; i++) {
        let value = 0;
        for (let b = 0; b < bits; b++) {
          const byteAt = cursor + Math.floor(bit / 8);
          if (byteAt >= view.length)
            throw new Error('Cineon pixel data is truncated (tight packing).');
          value = (value << 1) | (((view[byteAt] ?? 0) >> (7 - (bit % 8))) & 1);
          bit++;
        }
        out[i] = value;
      }
      cursor += Math.ceil(bit / 8) + eolPadding;
      return out;
    }
    if (mode > 6) throw new Error(`Cineon packing ${packing} is not read.`);
    const cellBits = mode <= 2 ? 8 : mode <= 4 ? 16 : 32;
    const leftJustified = mode % 2 === 1;
    if (bits > cellBits)
      throw new Error(`Cineon ${bits}-bit samples do not fit the ${cellBits}-bit packing cells.`);
    // Without the pack-across flag a cell holds one pixel when the
    // pixel fits; a pixel wider than the cell streams sample by
    // sample through successive cells.
    const perCell =
      interleave === 0 && channelCount > 1 && !packAcross && channelCount * bits <= cellBits
        ? channelCount
        : Math.floor(cellBits / bits);
    const cells = Math.ceil(count / perCell);
    const cellBytes = cellBits / 8;
    if (cursor + cells * cellBytes > view.length)
      throw new Error('Cineon pixel data is truncated (cell packing).');
    const mask = (1 << bits) - 1;
    for (let cell = 0; cell < cells; cell++) {
      const at = cursor + cell * cellBytes;
      const word =
        cellBits === 8
          ? (view[at] ?? 0)
          : cellBits === 16
            ? little
              ? view.readUInt16LE(at)
              : view.readUInt16BE(at)
            : little
              ? view.readUInt32LE(at)
              : view.readUInt32BE(at);
      // Fields run top-down within the cell; justification places
      // the field group at the top (left) or bottom (right).
      const groupBits = perCell * bits;
      const topPad = leftJustified ? cellBits - groupBits : 0;
      for (let field = 0; field < perCell; field++) {
        const index = cell * perCell + field;
        if (index >= count) break;
        const shift = topPad + (perCell - 1 - field) * bits;
        out[index] = (word >>> shift) & mask;
      }
    }
    cursor += cells * cellBytes + eolPadding;
    return out;
  };
  if (interleave === 0) {
    for (let y = 0; y < height; y++) {
      const line = readUnit(width * channelCount);
      for (let x = 0; x < width; x++)
        for (let channel = 0; channel < channelCount; channel++)
          putSample(channel, x, y, line[x * channelCount + channel] ?? 0);
    }
  } else if (interleave === 1) {
    for (let y = 0; y < height; y++)
      for (let channel = 0; channel < channelCount; channel++) {
        const row = readUnit(width);
        for (let x = 0; x < width; x++) putSample(channel, x, y, row[x] ?? 0);
      }
  } else {
    for (let channel = 0; channel < channelCount; channel++) {
      for (let y = 0; y < height; y++) {
        const row = readUnit(width);
        for (let x = 0; x < width; x++) putSample(channel, x, y, row[x] ?? 0);
      }
      cursor += eocPadding;
    }
  }
  const maxCode = 2 ** bits - 1;
  const normalized = (channel: number, code: number): number => {
    const { minData, maxData } = channels[channel]!;
    if (Number.isFinite(minData) && Number.isFinite(maxData) && maxData > minData)
      return (code - minData) / (maxData - minData);
    return code / maxCode;
  };
  const linear = new Float32Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const at = i * channelCount;
    if (density) {
      for (let channel = 0; channel < 3; channel++)
        linear[i * 4 + channel] = printingDensityToLinear(
          (samples[at + channel] ?? 0) / 2 ** (bits - 10),
        );
      linear[i * 4 + 3] = 1;
    } else if (grey) {
      const value =
        bits > 8
          ? srgbToLinear(normalized(0, samples[at] ?? 0))
          : srgbToLinear((samples[at] ?? 0) / maxCode);
      linear.set([value, value, value, 1], i * 4);
    } else {
      for (let channel = 0; channel < 3; channel++)
        linear[i * 4 + channel] = videoToLinear(
          normalized(channel, samples[at + channel] ?? 0),
          bits,
        );
      linear[i * 4 + 3] = rgba709
        ? Math.min(1, Math.max(0, normalized(3, samples[at + 3] ?? maxCode)))
        : 1;
    }
  }
  // Header chromaticities: white, red, green, blue xy pairs.
  let convertedPrimaries = false;
  if (rec709 || rgba709) {
    const pairs = [420, 428, 436, 444].map((at) => [f32(at), f32(at + 4)] as const);
    if (pairs.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y) && y > 0)) {
      const chromaticities: Chromaticities = [
        pairs[1]![0],
        pairs[1]![1],
        pairs[2]![0],
        pairs[2]![1],
        pairs[3]![0],
        pairs[3]![1],
        pairs[0]![0],
        pairs[0]![1],
      ];
      const isSrgb = chromaticities.every(
        (value, index) =>
          Math.abs(value - [0.64, 0.33, 0.3, 0.6, 0.15, 0.06, 0.3127, 0.329][index]!) < 1e-4,
      );
      if (!isSrgb) {
        convertPrimariesToSrgb(linear, chromaticities);
        convertedPrimaries = true;
      }
    }
  }
  const oriented = orientPixels(linear, width, height, orientation);
  const kind = density ? 'printing-density RGB' : grey ? 'grey' : 'Rec.709 RGB';
  const note =
    `Cineon ${little ? 'little' : 'big'}-endian, ${bits}-bit ${kind}, ` +
    `${['pixel', 'line', 'channel'][interleave]} interleave, packing ${packing}` +
    (density ? ', density linearised (black 95, white 685)' : '') +
    (negative ? ', negative sense reported (not inverted)' : '') +
    (bits > 8 || density || convertedPrimaries ? '; float master preserved' : '; 8-bit') +
    '.';
  if (bits > 8 || density || convertedPrimaries)
    return legacyMaster('cineon', oriented.width, oriented.height, oriented.pixels, 16, bits, note);
  return legacy8(
    'cineon',
    oriented.width,
    oriented.height,
    new Uint8Array(previewRgba(oriented.pixels)),
    bits,
    note,
  );
}
