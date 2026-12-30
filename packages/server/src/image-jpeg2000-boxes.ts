/**
 * JPEG 2000 container boxes + colour authoring (PLAN 27): the JP2
 * (ISO 15444-1) and JPX (ISO 15444-2) box layer Dockflow authors
 * itself around the ffmpeg/libopenjpeg codestream — file type brand,
 * image header, colour specification (enumerated sRGB/sYCC/CMYK or a
 * restricted-ICC `colr` box carrying the authored binary profile),
 * channel definitions (colour channels + alpha) and capture
 * resolution. The same parser reads containers back on open, so
 * CMYK/sYCC/ICC sources convert through Dockflow's own colour maths
 * instead of ffmpeg's limited-range YUV / alpha-channel guesses.
 * Pure byte + colour work; the encoder/decoder I/O lives in
 * `image-jpeg2000.ts` and `image-decoders.ts`.
 */
import {
  buildIccProfile,
  parseIccProfile,
  spaceMatrix,
  WORKING_SPACES,
  workingSpace,
} from '@dockflow/plugin-image/functions/image-colour';
import { rgbToCmykInk } from '@dockflow/plugin-image/functions/image-prepress';
import { linearToSrgbEncoded } from './image-depth';
import { srgbToLinear } from './image-hdr';

/** Colour spaces a JP2/JPX write can declare and encode. */
export type Jpeg2000ColourSpace =
  'srgb' | 'adobe-rgb' | 'prophoto' | 'display-p3' | 'sycc' | 'cmyk';

/** Enumerated colourspace values (ISO 15444-1 Table I.9 / -2). */
export const JPEG2000_ENUMERATED = { srgb: 16, sycc: 18, cmyk: 12 } as const;

export type Jpeg2000Colour =
  { kind: 'enumerated'; value: number } | { kind: 'icc'; method: number; profile: Uint8Array };

export interface Jpeg2000Channel {
  channel: number;
  /** 0 colour, 1 opacity, 2 premultiplied opacity. */
  type: number;
  association: number;
}

export interface Jpeg2000ContainerInfo {
  /** File type brand trimmed ('jp2', 'jpx', 'jpm', …); null = raw codestream. */
  brand: string | null;
  width: number;
  height: number;
  components: number;
  /** Per-component sample depths from the codestream SIZ marker. */
  bitDepths: number[];
  colour: Jpeg2000Colour | null;
  channels: Jpeg2000Channel[];
  resolutionDpi: number | null;
  /** Contiguous codestream boxes found (JPX compositing layers carry more). */
  codestreams: number;
}

const SIGNATURE = [0x00, 0x00, 0x00, 0x0c, 0x6a, 0x50, 0x20, 0x20, 0x0d, 0x0a, 0x87, 0x0a];

const u16 = (b: Uint8Array, at: number) => ((b[at] ?? 0) << 8) | (b[at + 1] ?? 0);
const u32 = (b: Uint8Array, at: number) =>
  (((b[at] ?? 0) << 24) | ((b[at + 1] ?? 0) << 16) | ((b[at + 2] ?? 0) << 8) | (b[at + 3] ?? 0)) >>>
  0;
const text = (b: Uint8Array, at: number, length: number) =>
  String.fromCharCode(...b.subarray(at, at + length));

interface Box {
  type: string;
  start: number;
  dataStart: number;
  end: number;
}

function boxesIn(bytes: Uint8Array, start: number, end: number): Box[] | null {
  const boxes: Box[] = [];
  let at = start;
  while (at + 8 <= end) {
    let length = u32(bytes, at);
    const type = text(bytes, at + 4, 4);
    let dataStart = at + 8;
    if (length === 1) {
      if (at + 16 > end) return null;
      const high = u32(bytes, at + 8);
      const low = u32(bytes, at + 12);
      if (high !== 0) return null; // >4 GiB box: refuse, never guess
      length = low;
      dataStart = at + 16;
    } else if (length === 0) length = end - at;
    if (length < dataStart - at || at + length > end) return null;
    boxes.push({ type, start: at, dataStart, end: at + length });
    at += length;
  }
  return at === end ? boxes : null;
}

/** SIZ marker facts from a codestream start; null when not a codestream. */
function codestreamInfo(
  bytes: Uint8Array,
  at: number,
): { width: number; height: number; components: number; bitDepths: number[] } | null {
  if (
    bytes[at] !== 0xff ||
    bytes[at + 1] !== 0x4f ||
    bytes[at + 2] !== 0xff ||
    bytes[at + 3] !== 0x51
  )
    return null;
  const siz = at + 4;
  const length = u16(bytes, siz);
  if (length < 38 || siz + length > bytes.length) return null;
  const width = u32(bytes, siz + 4) - u32(bytes, siz + 12);
  const height = u32(bytes, siz + 8) - u32(bytes, siz + 16);
  const components = u16(bytes, siz + 36);
  if (width <= 0 || height <= 0 || components < 1 || length < 38 + components * 3) return null;
  const bitDepths: number[] = [];
  for (let i = 0; i < components; i++) bitDepths.push(((bytes[siz + 38 + i * 3] ?? 0) & 0x7f) + 1);
  return { width, height, components, bitDepths };
}

/**
 * Parse a JP2/JPX/JPM container (or raw J2K codestream) header.
 * Null when the bytes are neither; malformed boxes refuse as null
 * so callers name the failure instead of decoding a guess.
 */
export function parseJpeg2000Container(bytes: Uint8Array): Jpeg2000ContainerInfo | null {
  const raw = codestreamInfo(bytes, 0);
  if (raw)
    return {
      brand: null,
      ...raw,
      colour: null,
      channels: [],
      resolutionDpi: null,
      codestreams: 1,
    };
  if (!SIGNATURE.every((byte, index) => bytes[index] === byte)) return null;
  const top = boxesIn(bytes, 0, bytes.length);
  if (!top) return null;
  const ftyp = top.find((box) => box.type === 'ftyp');
  const header = top.find((box) => box.type === 'jp2h');
  const streams = top.filter((box) => box.type === 'jp2c');
  if (!ftyp || ftyp.end - ftyp.dataStart < 8 || !streams.length) return null;
  const brand = text(bytes, ftyp.dataStart, 4).trim();
  const first = streams[0] as Box;
  const siz = codestreamInfo(bytes, first.dataStart);
  if (!siz) return null;
  let colour: Jpeg2000Colour | null = null;
  let channels: Jpeg2000Channel[] = [];
  let resolutionDpi: number | null = null;
  let width = siz.width;
  let height = siz.height;
  const headerBoxes = header ? boxesIn(bytes, header.dataStart, header.end) : null;
  for (const box of headerBoxes ?? []) {
    const data = box.dataStart;
    const size = box.end - data;
    if (box.type === 'ihdr' && size >= 14) {
      height = u32(bytes, data);
      width = u32(bytes, data + 4);
    } else if (box.type === 'colr' && size >= 3 && colour === null) {
      const method = bytes[data] ?? 0;
      if (method === 1 && size >= 7) colour = { kind: 'enumerated', value: u32(bytes, data + 3) };
      else if ((method === 2 || method === 3 || method === 4) && size > 3)
        colour = { kind: 'icc', method, profile: bytes.slice(data + 3, box.end) };
    } else if (box.type === 'cdef' && size >= 2) {
      const count = u16(bytes, data);
      if (size >= 2 + count * 6)
        channels = Array.from({ length: count }, (_, i) => ({
          channel: u16(bytes, data + 2 + i * 6),
          type: u16(bytes, data + 4 + i * 6),
          association: u16(bytes, data + 6 + i * 6),
        }));
    } else if (box.type === 'res ') {
      const inner = boxesIn(bytes, data, box.end);
      const resc = inner?.find((candidate) => candidate.type === 'resc');
      if (resc && resc.end - resc.dataStart >= 10) {
        const at = resc.dataStart;
        const vertical =
          (u16(bytes, at) / Math.max(1, u16(bytes, at + 2))) *
          10 ** (((bytes[at + 8] ?? 0) << 24) >> 24);
        if (vertical > 0) resolutionDpi = vertical * 0.0254;
      }
    }
  }
  return {
    brand,
    width,
    height,
    components: siz.components,
    bitDepths: siz.bitDepths,
    colour,
    channels,
    resolutionDpi,
    codestreams: streams.length,
  };
}

function box(type: string, payload: Buffer): Buffer {
  const out = Buffer.alloc(8 + payload.length);
  out.writeUInt32BE(out.length, 0);
  out.write(type, 4, 'ascii');
  payload.copy(out, 8);
  return out;
}

/** Capture-resolution box payload: pixels per metre as a rational ×10^exp. */
function resolutionBox(dpi: number): Buffer {
  // ppm = dpi / 0.0254 = dpi * 5000/127; store dpi*50/127 ×10^2 while
  // the numerator fits u16, scaling the exponent for larger values.
  let numerator = Math.round(dpi * 50);
  let exponent = 2;
  while (numerator > 0xffff && exponent < 9) {
    numerator = Math.round(numerator / 10);
    exponent++;
  }
  const resc = Buffer.alloc(10);
  resc.writeUInt16BE(numerator, 0);
  resc.writeUInt16BE(127, 2);
  resc.writeUInt16BE(numerator, 4);
  resc.writeUInt16BE(127, 6);
  resc.writeInt8(exponent, 8);
  resc.writeInt8(exponent, 9);
  return box('res ', box('resc', resc));
}

export interface WrapJpeg2000Options {
  brand: 'jp2' | 'jpx';
  width: number;
  height: number;
  components: number;
  bitDepth: 8 | 16;
  colourChannels: number;
  alpha: boolean;
  colourSpace: Jpeg2000ColourSpace;
  embedProfile: boolean;
  resolutionDpi?: number | undefined;
}

/** Author the JP2/JPX container around an encoded codestream. */
export function wrapJpeg2000Container(codestream: Buffer, options: WrapJpeg2000Options): Buffer {
  const brand = options.brand === 'jpx' ? 'jpx ' : 'jp2 ';
  const ftyp = box(
    'ftyp',
    Buffer.concat([
      Buffer.from(brand, 'ascii'),
      Buffer.from([0, 0, 0, 0]),
      Buffer.from(brand, 'ascii'),
      ...(options.brand === 'jpx' ? [Buffer.from('jp2 ', 'ascii')] : []),
    ]),
  );
  const ihdr = Buffer.alloc(14);
  ihdr.writeUInt32BE(options.height, 0);
  ihdr.writeUInt32BE(options.width, 4);
  ihdr.writeUInt16BE(options.components, 8);
  ihdr[10] = options.bitDepth - 1;
  ihdr[11] = 7; // compression type: JPEG 2000
  const enumerated =
    options.colourSpace === 'sycc'
      ? JPEG2000_ENUMERATED.sycc
      : options.colourSpace === 'cmyk'
        ? JPEG2000_ENUMERATED.cmyk
        : JPEG2000_ENUMERATED.srgb;
  const colr = options.embedProfile
    ? box(
        'colr',
        Buffer.concat([
          Buffer.from([2, 0, 0]), // restricted ICC profile
          Buffer.from(buildIccProfile(options.colourSpace)),
        ]),
      )
    : box(
        'colr',
        Buffer.concat([
          Buffer.from([1, 0, 0]),
          (() => {
            const value = Buffer.alloc(4);
            value.writeUInt32BE(enumerated, 0);
            return value;
          })(),
        ]),
      );
  const cdefPayload = Buffer.alloc(2 + options.components * 6);
  cdefPayload.writeUInt16BE(options.components, 0);
  for (let channel = 0; channel < options.components; channel++) {
    const at = 2 + channel * 6;
    const isAlpha = options.alpha && channel === options.components - 1;
    cdefPayload.writeUInt16BE(channel, at);
    cdefPayload.writeUInt16BE(isAlpha ? 1 : 0, at + 2);
    cdefPayload.writeUInt16BE(isAlpha ? 0 : channel + 1, at + 4);
  }
  const header = box(
    'jp2h',
    Buffer.concat([
      box('ihdr', ihdr),
      colr,
      box('cdef', cdefPayload),
      ...(options.resolutionDpi ? [resolutionBox(options.resolutionDpi)] : []),
    ]),
  );
  return Buffer.concat([Buffer.from(SIGNATURE), ftyp, header, box('jp2c', codestream)]);
}

const clamp01 = (value: number): number =>
  Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;

type Mat = [[number, number, number], [number, number, number], [number, number, number]];
const invert = (m: Mat): Mat => {
  const [[a, b, c], [d, e, f], [g, h, i]] = m;
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  const inv = (x: number, y: number, z: number, w: number) => (x * w - y * z) / det;
  return [
    [inv(e, f, h, i), inv(c, b, i, h), inv(b, c, e, f)],
    [inv(f, d, i, g), inv(a, c, g, i), inv(c, a, f, d)],
    [inv(d, e, g, h), inv(b, a, h, g), inv(a, b, d, e)],
  ];
};
const mul = (m: Mat, v: [number, number, number]): [number, number, number] =>
  m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]) as [number, number, number];

/** Linear sRGB → linear target working space (both D50-adapted matrices). */
function linearToSpace(
  linear: [number, number, number],
  spaceId: string,
): [number, number, number] {
  if (spaceId === 'srgb') return linear;
  const xyz = mul(spaceMatrix(workingSpace('srgb')) as Mat, linear);
  return mul(invert(spaceMatrix(workingSpace(spaceId)) as Mat), xyz);
}

/** Linear target working space → linear sRGB. */
function spaceToLinear(
  linear: [number, number, number],
  spaceId: string,
): [number, number, number] {
  if (spaceId === 'srgb') return linear;
  const xyz = mul(spaceMatrix(workingSpace(spaceId)) as Mat, linear);
  return mul(invert(spaceMatrix(workingSpace('srgb')) as Mat), xyz);
}

export interface ComponentLayout {
  /** Normalised 0..1 component samples, interleaved per pixel. */
  samples: Float32Array;
  components: number;
  colourChannels: number;
}

/**
 * Linear sRGB straight-alpha composite → normalised component
 * samples in the declared colour space. Without alpha the colour
 * premultiplies over black, as the format then carries no opacity.
 */
export function jpeg2000ComponentSamples(
  rgba: Float32Array,
  options: {
    colourSpace: Jpeg2000ColourSpace;
    embedProfile: boolean;
    alpha: boolean;
    cmykGcr?: number | undefined;
    cmykInkLimit?: number | undefined;
  },
): ComponentLayout {
  const colourChannels = options.colourSpace === 'cmyk' ? 4 : 3;
  const components = colourChannels + (options.alpha ? 1 : 0);
  const pixels = rgba.length / 4;
  const samples = new Float32Array(pixels * components);
  const space =
    options.colourSpace === 'sycc' || options.colourSpace === 'cmyk'
      ? null
      : workingSpace(options.colourSpace);
  for (let pixel = 0; pixel < pixels; pixel++) {
    const at = pixel * 4;
    const alpha = clamp01(rgba[at + 3] ?? 1);
    const scale = options.alpha ? 1 : alpha;
    const linear: [number, number, number] = [
      (rgba[at] ?? 0) * scale,
      (rgba[at + 1] ?? 0) * scale,
      (rgba[at + 2] ?? 0) * scale,
    ];
    const out = pixel * components;
    if (options.colourSpace === 'cmyk') {
      const encoded = linear.map((v) => clamp01(linearToSrgbEncoded(v)) * 255);
      const cmyk = rgbToCmykInk(
        encoded[0] ?? 0,
        encoded[1] ?? 0,
        encoded[2] ?? 0,
        options.cmykGcr ?? 1,
        options.cmykInkLimit ?? 3,
      );
      samples.set(cmyk, out);
    } else if (options.colourSpace === 'sycc') {
      const [r = 0, g = 0, b = 0] = linear.map((v) => clamp01(linearToSrgbEncoded(v)));
      samples[out] = 0.299 * r + 0.587 * g + 0.114 * b;
      samples[out + 1] = 0.5 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      samples[out + 2] = 0.5 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    } else if (space && options.embedProfile) {
      // Pixels encode with the authored profile's own TRC (gamma), so
      // the embedded profile describes the samples truthfully.
      const converted = linearToSpace(linear, space.id);
      for (let channel = 0; channel < 3; channel++)
        samples[out + channel] = clamp01(converted[channel] ?? 0) ** (1 / space.gamma);
    } else {
      for (let channel = 0; channel < 3; channel++)
        samples[out + channel] = clamp01(linearToSrgbEncoded(linear[channel] ?? 0));
    }
    if (options.alpha) samples[out + colourChannels] = alpha;
  }
  return { samples, components, colourChannels };
}

/** Working-space id an embedded ICC profile names, when Dockflow authors it. */
export function recognisedIccSpace(profile: Uint8Array): string | null {
  const parsed = parseIccProfile(profile);
  if (!parsed?.name) return null;
  return WORKING_SPACES.find((space) => space.name === parsed.name)?.id ?? null;
}

/**
 * Normalised component samples from a decoded container → linear
 * sRGB straight-alpha float, for the colour spaces Dockflow
 * converts itself (CMYK, sYCC, authored-ICC RGB). Null when the
 * container colour is not one of those (ffmpeg's conversion stands).
 */
export function jpeg2000SamplesToLinear(
  samples: Float32Array,
  info: Jpeg2000ContainerInfo,
): Float32Array | null {
  const colour = info.colour;
  if (!colour) return null;
  const alphaChannel = info.channels.find((channel) => channel.type === 1 || channel.type === 2);
  const pixels = samples.length / info.components;
  const rgba = new Float32Array(pixels * 4);
  const alphaAt = (pixel: number, colourChannels: number) =>
    alphaChannel
      ? clamp01(samples[pixel * info.components + alphaChannel.channel] ?? 1)
      : info.components > colourChannels
        ? clamp01(samples[pixel * info.components + colourChannels] ?? 1)
        : 1;
  if (colour.kind === 'enumerated' && colour.value === JPEG2000_ENUMERATED.cmyk) {
    if (info.components < 4) return null;
    for (let pixel = 0; pixel < pixels; pixel++) {
      const at = pixel * info.components;
      const [c = 0, m = 0, y = 0, k = 0] = [0, 1, 2, 3].map((channel) =>
        clamp01(samples[at + channel] ?? 0),
      );
      const encoded = [(1 - c) * (1 - k), (1 - m) * (1 - k), (1 - y) * (1 - k)];
      for (let channel = 0; channel < 3; channel++)
        rgba[pixel * 4 + channel] = srgbToLinear(encoded[channel] ?? 0);
      rgba[pixel * 4 + 3] = alphaAt(pixel, 4);
    }
    return rgba;
  }
  if (colour.kind === 'enumerated' && colour.value === JPEG2000_ENUMERATED.sycc) {
    if (info.components < 3) return null;
    for (let pixel = 0; pixel < pixels; pixel++) {
      const at = pixel * info.components;
      const y = samples[at] ?? 0;
      const cb = (samples[at + 1] ?? 0.5) - 0.5;
      const cr = (samples[at + 2] ?? 0.5) - 0.5;
      const encoded = [y + 1.402 * cr, y - 0.344136 * cb - 0.714136 * cr, y + 1.772 * cb];
      for (let channel = 0; channel < 3; channel++)
        rgba[pixel * 4 + channel] = srgbToLinear(clamp01(encoded[channel] ?? 0));
      rgba[pixel * 4 + 3] = alphaAt(pixel, 3);
    }
    return rgba;
  }
  if (colour.kind === 'icc') {
    const spaceId = recognisedIccSpace(colour.profile);
    if (!spaceId || info.components < 3) return null;
    const gamma = workingSpace(spaceId).gamma;
    for (let pixel = 0; pixel < pixels; pixel++) {
      const at = pixel * info.components;
      const linear = [0, 1, 2].map((channel) => clamp01(samples[at + channel] ?? 0) ** gamma) as [
        number,
        number,
        number,
      ];
      const srgb = spaceToLinear(linear, spaceId);
      for (let channel = 0; channel < 3; channel++) rgba[pixel * 4 + channel] = srgb[channel] ?? 0;
      rgba[pixel * 4 + 3] = alphaAt(pixel, 3);
    }
    return rgba;
  }
  return null;
}
