import { detectFormat, type RawImage } from '@dockflow/lib/image/image-access-formats/part-02';

export function decodeTga(bytes: Uint8Array): RawImage {
  const idLength = bytes[0] ?? 0;
  const colourMapType = bytes[1];
  const imageType = bytes[2] ?? 0;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = v.getUint16(12, true);
  const height = v.getUint16(14, true);
  const bpp = bytes[16] ?? 0;
  const descriptor = bytes[17] ?? 0;
  if (colourMapType !== 0 || ![2, 3, 10, 11].includes(imageType) || ![8, 24, 32].includes(bpp)) {
    throw new Error(`Unsupported TGA (type ${imageType}, bpp ${bpp}, colour map ${colourMapType})`);
  }
  const bytesPerPx = bpp / 8;
  let pos = 18 + idLength;
  const total = width * height;
  const pixels = new Uint8Array(total * 4);
  const readPx = (at: number, into: number) => {
    if (bpp === 8) {
      pixels[into] = pixels[into + 1] = pixels[into + 2] = bytes[at] ?? 0;
      pixels[into + 3] = 255;
    } else {
      pixels[into] = bytes[at + 2] ?? 0;
      pixels[into + 1] = bytes[at + 1] ?? 0;
      pixels[into + 2] = bytes[at] ?? 0;
      pixels[into + 3] = bpp === 32 ? (bytes[at + 3] ?? 0) : 255;
    }
  };
  if (imageType === 2 || imageType === 3) {
    for (let i = 0; i < total; i++) readPx(pos + i * bytesPerPx, i * 4);
  } else {
    let i = 0;
    while (i < total) {
      const packet = bytes[pos++] ?? 0;
      const count = (packet & 0x7f) + 1;
      if (packet & 0x80) {
        for (let k = 0; k < count; k++) readPx(pos, (i + k) * 4);
        pos += bytesPerPx;
      } else {
        for (let k = 0; k < count; k++) readPx(pos + k * bytesPerPx, (i + k) * 4);
        pos += count * bytesPerPx;
      }
      i += count;
    }
  }
  const topOrigin = (descriptor & 0x20) !== 0;
  if (topOrigin) return { width, height, data: pixels };
  const data = new Uint8Array(total * 4);
  for (let y = 0; y < height; y++) {
    data.set(
      pixels.subarray((height - 1 - y) * width * 4, (height - y) * width * 4),
      y * width * 4,
    );
  }
  return { width, height, data };
}

export function encodePnm(img: RawImage, kind: 'ppm' | 'pgm' | 'pbm' | 'pam'): Uint8Array {
  const enc = new TextEncoder();
  if (kind === 'pam') {
    const head = enc.encode(
      `P7\nWIDTH ${img.width}\nHEIGHT ${img.height}\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n`,
    );
    const out = new Uint8Array(head.length + img.data.length);
    out.set(head, 0);
    out.set(img.data, head.length);
    return out;
  }
  if (kind === 'ppm') {
    const head = enc.encode(`P6\n${img.width} ${img.height}\n255\n`);
    const body = new Uint8Array(img.width * img.height * 3);
    for (let i = 0; i < img.width * img.height; i++)
      body.set(img.data.subarray(i * 4, i * 4 + 3), i * 3);
    const out = new Uint8Array(head.length + body.length);
    out.set(head, 0);
    out.set(body, head.length);
    return out;
  }
  if (kind === 'pgm') {
    const head = enc.encode(`P5\n${img.width} ${img.height}\n255\n`);
    const body = new Uint8Array(img.width * img.height);
    for (let i = 0; i < body.length; i++) {
      body[i] = Math.round(
        0.2126 * (img.data[i * 4] ?? 0) +
          0.7152 * (img.data[i * 4 + 1] ?? 0) +
          0.0722 * (img.data[i * 4 + 2] ?? 0),
      );
    }
    const out = new Uint8Array(head.length + body.length);
    out.set(head, 0);
    out.set(body, head.length);
    return out;
  }
  const head = enc.encode(`P4\n${img.width} ${img.height}\n`);
  const rowBytes = Math.ceil(img.width / 8);
  const body = new Uint8Array(rowBytes * img.height);
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      const i = (y * img.width + x) * 4;
      const lum =
        0.2126 * (img.data[i] ?? 0) +
        0.7152 * (img.data[i + 1] ?? 0) +
        0.0722 * (img.data[i + 2] ?? 0);
      if (lum < 128)
        body[y * rowBytes + (x >> 3)] = (body[y * rowBytes + (x >> 3)] ?? 0) | (0x80 >> (x & 7)); // PBM: 1 = black
    }
  }
  const out = new Uint8Array(head.length + body.length);
  out.set(head, 0);
  out.set(body, head.length);
  return out;
}

export function decodePnm(bytes: Uint8Array): RawImage {
  const text = new TextDecoder('latin1').decode(bytes);
  const magic = text.slice(0, 2);
  if (magic === 'P7') {
    const end = text.indexOf('ENDHDR\n');
    if (end < 0) throw new Error('Invalid PAM header');
    const header = text.slice(0, end);
    const field = (name: string) => Number(new RegExp(`${name} (\\d+)`).exec(header)?.[1] ?? 0);
    const width = field('WIDTH');
    const height = field('HEIGHT');
    const depth = field('DEPTH');
    const maxval = field('MAXVAL') || 255;
    const body = bytes.subarray(end + 7);
    const data = new Uint8Array(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      const s = i * depth;
      const scale = (v: number) => Math.round((v / maxval) * 255);
      if (depth >= 3) {
        data[i * 4] = scale(body[s] ?? 0);
        data[i * 4 + 1] = scale(body[s + 1] ?? 0);
        data[i * 4 + 2] = scale(body[s + 2] ?? 0);
      } else {
        const g = scale(body[s] ?? 0);
        data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = g;
      }
      data[i * 4 + 3] = depth === 4 || depth === 2 ? scale(body[s + depth - 1] ?? 0) : 255;
    }
    return { width, height, data };
  }
  if (!/^P[1-6]$/.test(magic)) throw new Error('Not a Netpbm file');
  // Tokenise header (comments allowed), tracking byte offset of raster.
  let pos = 2;
  const tokens: string[] = [];
  const need = magic === 'P1' || magic === 'P4' ? 2 : 3;
  while (tokens.length < need) {
    while (pos < bytes.length && /\s/.test(String.fromCharCode(bytes[pos] ?? 0))) pos++;
    if (bytes[pos] === 0x23) {
      while (pos < bytes.length && bytes[pos] !== 0x0a) pos++;
      continue;
    }
    const start = pos;
    while (pos < bytes.length && !/\s/.test(String.fromCharCode(bytes[pos] ?? 0))) pos++;
    tokens.push(text.slice(start, pos));
  }
  pos++; // single whitespace before raster
  const width = Number(tokens[0]);
  const height = Number(tokens[1]);
  const maxval = need === 3 ? Number(tokens[2]) : 1;
  const data = new Uint8Array(width * height * 4);
  const ascii = magic === 'P1' || magic === 'P2' || magic === 'P3';
  const values: number[] = ascii ? text.slice(pos).trim().split(/\s+/).map(Number) : [];
  const sample = (index: number) => (ascii ? values[index] : bytes[pos + index]);
  const scale = (v: number) => Math.round((v / maxval) * 255);
  for (let i = 0; i < width * height; i++) {
    if (magic === 'P3' || magic === 'P6') {
      data[i * 4] = scale(sample(i * 3) ?? 0);
      data[i * 4 + 1] = scale(sample(i * 3 + 1) ?? 0);
      data[i * 4 + 2] = scale(sample(i * 3 + 2) ?? 0);
    } else if (magic === 'P2' || magic === 'P5') {
      const g = scale(sample(i) ?? 0);
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = g;
    } else if (magic === 'P1') {
      const g = sample(i) === 1 ? 0 : 255;
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = g;
    } else {
      const rowBytes = Math.ceil(width / 8);
      const bit =
        ((bytes[pos + Math.floor(i / width) * rowBytes + ((i % width) >> 3)] ?? 0) >>
          (7 - (i % 8))) &
        1;
      const g = bit === 1 ? 0 : 255;
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = g;
    }
    data[i * 4 + 3] = 255;
  }
  return { width, height, data };
}

/** ICO with a PNG-embedded entry (Vista+ style). */
export function encodeIco(pngBytes: Uint8Array, width: number, height: number): Uint8Array {
  const out = new Uint8Array(6 + 16 + pngBytes.length);
  const v = new DataView(out.buffer);
  v.setUint16(2, 1, true);
  v.setUint16(4, 1, true);
  out[6] = width >= 256 ? 0 : width;
  out[7] = height >= 256 ? 0 : height;
  v.setUint16(10, 1, true);
  v.setUint16(12, 32, true);
  v.setUint32(14, pngBytes.length, true);
  v.setUint32(18, 22, true);
  out.set(pngBytes, 22);
  return out;
}
export function decodeIcoPng(bytes: Uint8Array): Uint8Array {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (v.getUint16(2, true) !== 1 || v.getUint16(4, true) < 1) throw new Error('Not an ICO file');
  const size = v.getUint32(14, true);
  const offset = v.getUint32(18, true);
  const entry = bytes.subarray(offset, offset + size);
  if (detectFormat(entry) !== 'png')
    throw new Error('ICO entry is BMP-embedded (legacy); PNG-embedded icons supported');
  return entry;
}

export const wbmpVarint = (n: number): number[] => {
  const groups = [n & 0x7f];
  n >>= 7;
  while (n > 0) {
    groups.unshift(n & 0x7f);
    n >>= 7;
  }
  return groups.map((g, i) => (i < groups.length - 1 ? g | 0x80 : g));
};
export function encodeWbmp(img: RawImage): Uint8Array {
  const head = [0, 0, ...wbmpVarint(img.width), ...wbmpVarint(img.height)];
  const rowBytes = Math.ceil(img.width / 8);
  const body = new Uint8Array(rowBytes * img.height);
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      const i = (y * img.width + x) * 4;
      const lum =
        0.2126 * (img.data[i] ?? 0) +
        0.7152 * (img.data[i + 1] ?? 0) +
        0.0722 * (img.data[i + 2] ?? 0);
      if (lum >= 128)
        body[y * rowBytes + (x >> 3)] = (body[y * rowBytes + (x >> 3)] ?? 0) | (0x80 >> (x & 7)); // WBMP: 1 = white
    }
  }
  const out = new Uint8Array(head.length + body.length);
  out.set(head, 0);
  out.set(body, head.length);
  return out;
}
export function decodeWbmp(bytes: Uint8Array): RawImage {
  let pos = 0;
  const readVarint = () => {
    let value = 0;
    for (;;) {
      const b = bytes[pos++] ?? 0;
      value = (value << 7) | (b & 0x7f);
      if (!(b & 0x80)) return value;
    }
  };
  if (bytes[pos++] !== 0 || bytes[pos++] !== 0) throw new Error('Unsupported WBMP header');
  const width = readVarint();
  const height = readVarint();
  const rowBytes = Math.ceil(width / 8);
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const bit = ((bytes[pos + y * rowBytes + (x >> 3)] ?? 0) >> (7 - (x & 7))) & 1;
      const g = bit === 1 ? 255 : 0;
      const i = (y * width + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = g;
      data[i + 3] = 255;
    }
  }
  return { width, height, data };
}

/* ---------------- swatches + LUT ---------------- */

export interface Swatch {
  name: string;
  r: number;
  g: number;
  b: number;
}

export function encodeAco(swatches: Swatch[]): Uint8Array {
  // Version 1 block then version 2 block (with UTF-16 names), as Photoshop writes.
  const parts: number[] = [];
  const u16 = (n: number) => parts.push((n >> 8) & 255, n & 255);
  u16(1);
  u16(swatches.length);
  for (const s of swatches) {
    u16(0);
    u16(s.r * 257);
    u16(s.g * 257);
    u16(s.b * 257);
    u16(0);
  }
  u16(2);
  u16(swatches.length);
  for (const s of swatches) {
    u16(0);
    u16(s.r * 257);
    u16(s.g * 257);
    u16(s.b * 257);
    u16(0);
    u16(0);
    u16(s.name.length + 1); // u32 name length incl. terminator
    for (const ch of s.name) u16(ch.charCodeAt(0));
    u16(0);
  }
  return new Uint8Array(parts);
}
export function decodeAco(bytes: Uint8Array): Swatch[] {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 0;
  const readBlock = (version: number): Swatch[] => {
    const count = v.getUint16(pos + 2, false);
    pos += 4;
    const out: Swatch[] = [];
    for (let i = 0; i < count; i++) {
      const space = v.getUint16(pos, false);
      const c = [0, 1, 2, 3].map((k) => v.getUint16(pos + 2 + k * 2, false));
      pos += 10;
      let name = `Swatch ${i + 1}`;
      if (version === 2) {
        const len = v.getUint32(pos, false);
        pos += 4;
        let text = '';
        for (let k = 0; k < len; k++) {
          const code = v.getUint16(pos, false);
          pos += 2;
          if (code) text += String.fromCharCode(code);
        }
        if (text) name = text;
      }
      if (space === 0)
        out.push({ name, r: (c[0] ?? 0) >> 8, g: (c[1] ?? 0) >> 8, b: (c[2] ?? 0) >> 8 });
      else if (space === 2)
        out.push({
          name,
          r: 255 - ((c[0] ?? 0) >> 8),
          g: 255 - ((c[1] ?? 0) >> 8),
          b: 255 - ((c[2] ?? 0) >> 8),
        }); // CMYK approx
      else if (space === 8) {
        const g = Math.round(((c[0] ?? 0) / 10000) * 255);
        out.push({ name, r: g, g, b: g });
      }
    }
    return out;
  };
  const version = v.getUint16(0, false);
  const first = readBlock(version);
  if (version === 1 && pos + 4 <= bytes.length && v.getUint16(pos, false) === 2) {
    return readBlock(2);
  }
  return first;
}

export function encodeAse(swatches: Swatch[], groupName = 'Dockflow'): Uint8Array {
  const parts: number[] = [];
  const push = (...b: number[]) => parts.push(...b);
  const u16 = (n: number) => push((n >> 8) & 255, n & 255);
  const u32 = (n: number) => push((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
  const f32 = (n: number) => {
    const buf = new DataView(new ArrayBuffer(4));
    buf.setFloat32(0, n, false);
    push(buf.getUint8(0), buf.getUint8(1), buf.getUint8(2), buf.getUint8(3));
  };
  const nameBlock = (name: string) => {
    u16(name.length + 1);
    for (const ch of name) u16(ch.charCodeAt(0));
    u16(0);
  };
  push(0x41, 0x53, 0x45, 0x46);
  u16(1);
  u16(0);
  u32(swatches.length + 2);
  // group start
  const groupBodyStart = parts.length;
  u16(0xc001);
  u32(0);
  const groupLenAt = parts.length - 4;
  nameBlock(groupName);
  const groupLen = parts.length - groupBodyStart - 6;
  parts[groupLenAt] = (groupLen >>> 24) & 255;
  parts[groupLenAt + 1] = (groupLen >>> 16) & 255;
  parts[groupLenAt + 2] = (groupLen >>> 8) & 255;
  parts[groupLenAt + 3] = groupLen & 255;
  for (const s of swatches) {
    const start = parts.length;
    u16(0x0001);
    u32(0);
    const lenAt = parts.length - 4;
    nameBlock(s.name);
    push(0x52, 0x47, 0x42, 0x20); // 'RGB '
    f32(s.r / 255);
    f32(s.g / 255);
    f32(s.b / 255);
    u16(2); // normal colour
    const len = parts.length - start - 6;
    parts[lenAt] = (len >>> 24) & 255;
    parts[lenAt + 1] = (len >>> 16) & 255;
    parts[lenAt + 2] = (len >>> 8) & 255;
    parts[lenAt + 3] = len & 255;
  }
  u16(0xc002);
  u32(0);
  return new Uint8Array(parts);
}
export function decodeAse(bytes: Uint8Array): Swatch[] {
  if (detectFormat(bytes) !== 'ase') throw new Error('Not an ASE file');
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 12;
  const out: Swatch[] = [];
  const readName = () => {
    const len = v.getUint16(pos, false);
    pos += 2;
    let text = '';
    for (let k = 0; k < len; k++) {
      const code = v.getUint16(pos, false);
      pos += 2;
      if (code) text += String.fromCharCode(code);
    }
    return text;
  };
  while (pos + 6 <= bytes.length) {
    const type = v.getUint16(pos, false);
    const len = v.getUint32(pos + 2, false);
    pos += 6;
    const blockEnd = pos + len;
    if (type === 0x0001) {
      const name = readName();
      const model = new TextDecoder().decode(bytes.subarray(pos, pos + 4));
      pos += 4;
      if (model === 'RGB ') {
        const r = v.getFloat32(pos, false);
        const g = v.getFloat32(pos + 4, false);
        const b = v.getFloat32(pos + 8, false);
        out.push({ name, r: Math.round(r * 255), g: Math.round(g * 255), b: Math.round(b * 255) });
      } else if (model === 'CMYK') {
        const [c = 0, m = 0, y = 0, k = 0] = [0, 1, 2, 3].map((i) =>
          v.getFloat32(pos + i * 4, false),
        );
        out.push({
          name,
          r: Math.round(255 * (1 - c) * (1 - k)),
          g: Math.round(255 * (1 - m) * (1 - k)),
          b: Math.round(255 * (1 - y) * (1 - k)),
        });
      } else if (model === 'Gray') {
        const g = Math.round(v.getFloat32(pos, false) * 255);
        out.push({ name, r: g, g, b: g });
      }
    }
    pos = blockEnd;
  }
  return out;
}

export interface CubeLut {
  title: string;
  size: number;
  domainMin: [number, number, number];
  domainMax: [number, number, number];
  table: Float32Array;
}
export function parseCubeLut(text: string): CubeLut {
  let title = 'Untitled';
  let size = 0;
  const domainMin: [number, number, number] = [0, 0, 0];
  const domainMax: [number, number, number] = [1, 1, 1];
  const values: number[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const titleMatch = /^TITLE\s+"(.*)"$/.exec(line);
    if (titleMatch) {
      title = titleMatch[1] ?? '';
      continue;
    }
    if (line.startsWith('LUT_3D_SIZE')) {
      size = Number(line.split(/\s+/)[1]);
      continue;
    }
    if (line.startsWith('DOMAIN_MIN')) {
      line
        .split(/\s+/)
        .slice(1)
        .forEach((n, i) => {
          domainMin[i] = Number(n);
        });
      continue;
    }
    if (line.startsWith('DOMAIN_MAX')) {
      line
        .split(/\s+/)
        .slice(1)
        .forEach((n, i) => {
          domainMax[i] = Number(n);
        });
      continue;
    }
    if (/^[A-Z_]/.test(line)) continue;
    const nums = line.split(/\s+/).map(Number);
    if (nums.length === 3 && nums.every(Number.isFinite)) values.push(...nums);
  }
  if (!size || values.length !== size ** 3 * 3) {
    throw new Error(`Invalid .cube LUT (size ${size}, ${values.length / 3} entries)`);
  }
  return { title, size, domainMin, domainMax, table: new Float32Array(values) };
}
export function serializeCubeLut(lut: CubeLut): string {
  const lines = [
    `TITLE "${lut.title}"`,
    `LUT_3D_SIZE ${lut.size}`,
    `DOMAIN_MIN ${lut.domainMin.join(' ')}`,
    `DOMAIN_MAX ${lut.domainMax.join(' ')}`,
  ];
  for (let i = 0; i < lut.table.length; i += 3) {
    lines.push(
      `${(lut.table[i] ?? 0).toFixed(6)} ${(lut.table[i + 1] ?? 0).toFixed(6)} ${(lut.table[i + 2] ?? 0).toFixed(6)}`,
    );
  }
  return `${lines.join('\n')}\n`;
}
/** Identity or simple grade LUT generator (warm/cool/mono/contrast). */
export function generateCubeLut(
  size: number,
  grade: 'identity' | 'warm' | 'cool' | 'mono' | 'contrast',
): CubeLut {
  const table = new Float32Array(size ** 3 * 3);
  let i = 0;
  for (let b = 0; b < size; b++)
    for (let g = 0; g < size; g++)
      for (let r = 0; r < size; r++) {
        let [rr, gg, bb] = [r / (size - 1), g / (size - 1), b / (size - 1)];
        if (grade === 'warm') {
          rr = Math.min(1, rr * 1.08);
          bb *= 0.92;
        }
        if (grade === 'cool') {
          bb = Math.min(1, bb * 1.08);
          rr *= 0.92;
        }
        if (grade === 'mono') {
          const y = 0.2126 * rr + 0.7152 * gg + 0.0722 * bb;
          rr = gg = bb = y;
        }
        if (grade === 'contrast') {
          const f = (v: number) => Math.min(1, Math.max(0, (v - 0.5) * 1.25 + 0.5));
          rr = f(rr);
          gg = f(gg);
          bb = f(bb);
        }
        table[i++] = rr;
        table[i++] = gg;
        table[i++] = bb;
      }
  return { title: `Dockflow ${grade}`, size, domainMin: [0, 0, 0], domainMax: [1, 1, 1], table };
}
export function applyCubeLut(img: RawImage, lut: CubeLut): RawImage {
  const data = new Uint8Array(img.data);
  const n = lut.size;
  const sample = (r: number, g: number, b: number, channel: number) => {
    const idx = ((b * n + g) * n + r) * 3 + channel;
    return lut.table[idx];
  };
  for (let i = 0; i < data.length; i += 4) {
    const coords = [0, 1, 2].map((c) => {
      const v =
        ((data[i + c] ?? 0) / 255 - (lut.domainMin[c] ?? 0)) /
        ((lut.domainMax[c] ?? 0) - (lut.domainMin[c] ?? 0) || 1);
      return Math.min(1, Math.max(0, v)) * (n - 1);
    });
    const lo = coords.map(Math.floor);
    const hi = lo.map((v) => Math.min(n - 1, v + 1));
    const frac = coords.map((v, c) => v - (lo[c] ?? 0));
    for (let c = 0; c < 3; c++) {
      let value = 0;
      for (const [rb = 0, rw = 0] of [
        [lo[0], 1 - (frac[0] ?? 0)],
        [hi[0], frac[0]],
      ] as const)
        for (const [gb = 0, gw = 0] of [
          [lo[1], 1 - (frac[1] ?? 0)],
          [hi[1], frac[1]],
        ] as const)
          for (const [bb = 0, bw = 0] of [
            [lo[2], 1 - (frac[2] ?? 0)],
            [hi[2], frac[2]],
          ] as const)
            value += (sample(rb, gb, bb, c) ?? 0) * rw * gw * bw;
      data[i + c] = Math.round(Math.min(1, Math.max(0, value)) * 255);
    }
  }
  return { width: img.width, height: img.height, data };
}

/* ---------------- fidelity + clipboard/drop planning ---------------- */

export interface FidelityFeature {
  feature: string;
  present: boolean;
  preserved: 'full' | 'partial' | 'flattened' | 'status';
}
