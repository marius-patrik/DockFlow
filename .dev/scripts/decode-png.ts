import { inflateSync } from 'node:zlib';
import { CHANNELS, PNG_SIGNATURE, type PngImage } from './visual-regression';

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

export function decodePng(bytes: Uint8Array): PngImage {
  if (bytes.length < 8 || PNG_SIGNATURE.some((v, i) => bytes[i] !== v))
    throw new Error('not a PNG file');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = -1;
  let interlace = 0;
  const idat: Uint8Array[] = [];
  while (offset + 8 <= bytes.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = view.getUint32(offset + 8);
      height = view.getUint32(offset + 12);
      bitDepth = data[8] ?? 0;
      colorType = data[9] ?? -1;
      interlace = data[12] ?? 0;
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    offset += 12 + length;
  }
  const channels = CHANNELS[colorType];
  if (!width || !height || channels === undefined)
    throw new Error(`unsupported PNG colour type ${colorType}`);
  if (bitDepth !== 8) throw new Error(`unsupported PNG bit depth ${bitDepth} (8 only)`);
  if (interlace !== 0) throw new Error('interlaced PNG not supported');
  const raw = inflateSync(Buffer.concat(idat.map((d) => Buffer.from(d))));
  const stride = width * channels;
  if (raw.length < height * (stride + 1)) throw new Error('truncated PNG pixel data');
  const unfiltered = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)] ?? 0;
    const row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const prev = y > 0 ? unfiltered.subarray((y - 1) * stride, y * stride) : null;
    const out = unfiltered.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? (out[x - channels] ?? 0) : 0;
      const up = prev ? (prev[x] ?? 0) : 0;
      const upLeft = prev && x >= channels ? (prev[x - channels] ?? 0) : 0;
      const value = row[x] ?? 0;
      out[x] =
        filter === 0
          ? value
          : filter === 1
            ? value + left
            : filter === 2
              ? value + up
              : filter === 3
                ? value + ((left + up) >> 1)
                : filter === 4
                  ? value + paeth(left, up, upLeft)
                  : (() => {
                      throw new Error(`unsupported PNG filter ${filter}`);
                    })();
    }
  }
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const src = i * channels;
    const dst = i * 4;
    if (channels === 1) {
      data[dst] = data[dst + 1] = data[dst + 2] = unfiltered[src] ?? 0;
      data[dst + 3] = 255;
    } else if (channels === 2) {
      data[dst] = data[dst + 1] = data[dst + 2] = unfiltered[src] ?? 0;
      data[dst + 3] = unfiltered[src + 1] ?? 255;
    } else {
      data[dst] = unfiltered[src] ?? 0;
      data[dst + 1] = unfiltered[src + 1] ?? 0;
      data[dst + 2] = unfiltered[src + 2] ?? 0;
      data[dst + 3] = channels === 4 ? (unfiltered[src + 3] ?? 255) : 255;
    }
  }
  return { width, height, data };
}
