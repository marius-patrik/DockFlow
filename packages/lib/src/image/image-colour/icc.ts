/**
 * Image slice 29 (§44): binary ICC v2 matrix profile builder/parser
 * and JPEG APP2 / PNG iCCP containers. Pure byte work; PNG profile
 * compression is injected by the caller (lib has no node imports).
 */
import { workingSpace } from '@dockflow/lib/image/image-colour/catalogue';
import { spaceMatrix } from '@dockflow/lib/image/image-colour/maths';

const enc = new TextEncoder();
const dec = new TextDecoder();

function u32be(v: number): number[] {
  return [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
}
function s15Fixed16(v: number): number[] {
  return u32be(Math.round(v * 65536) >>> 0);
}
const pad4 = (bytes: number[]) => {
  while (bytes.length % 4) bytes.push(0);
  return bytes;
};
const sig = (s: string) => [...enc.encode(s.padEnd(4, ' ').slice(0, 4))];

function xyzTag(xyz: [number, number, number]): number[] {
  return [...sig('XYZ '), 0, 0, 0, 0, ...xyz.flatMap(s15Fixed16)];
}
function curveTag(gamma: number): number[] {
  const g = Math.round(gamma * 256);
  return [...sig('curv'), 0, 0, 0, 0, 0, 0, 0, 1, (g >> 8) & 255, g & 255];
}
function textTag(text: string): number[] {
  return pad4([...sig('text'), 0, 0, 0, 0, ...enc.encode(text), 0]);
}
function descTag(text: string): number[] {
  const ascii = [...enc.encode(text), 0];
  return pad4([
    ...sig('desc'),
    0,
    0,
    0,
    0,
    ...u32be(ascii.length),
    ...ascii,
    ...u32be(0),
    ...u32be(0),
    0,
    0,
    ...new Array(67).fill(0),
  ]);
}

/** D50 PCS illuminant XYZ written at header offset 68. */
export const PCS_ILLUMINANT: [number, number, number] = [0.9642, 1, 0.8249];

export const iccSig = sig;
export const iccU32be = u32be;
export const iccS15Fixed16 = s15Fixed16;
export const iccXyzTag = xyzTag;
export const iccTextTag = textTag;
export const iccDescTag = descTag;
export const iccCurveTag = curveTag;

/** multiLocalizedUnicodeType (the v4 desc/cprt form), one en-US record. */
export function iccMlucTag(text: string): number[] {
  const utf16: number[] = [];
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    utf16.push((code >> 8) & 255, code & 255);
  }
  return pad4([
    ...sig('mluc'),
    0,
    0,
    0,
    0,
    ...u32be(1), // record count
    ...u32be(12), // record size
    ...enc.encode('enUS'),
    ...u32be(utf16.length),
    ...u32be(28), // string offset from tag start
    ...utf16,
  ]);
}

export interface IccHeaderFields {
  /** Version bytes, e.g. [0x02, 0x10, 0, 0] for v2.1. */
  version: [number, number, number, number];
  deviceClass: string;
  colourSpace: string;
  pcs: string;
  /** Primary platform signature at offset 40. */
  platform?: string | undefined;
  /** Rendering intent at offset 64: 0 perceptual, 1 relative, 2 saturation, 3 absolute. */
  intent?: number | undefined;
}

/**
 * Assemble a binary ICC profile: 128-byte header (size, CMM, version,
 * device class, colour space, PCS, date, 'acsp' at 36, platform at
 * 40, intent at 64, D50 PCS illuminant at 68), tag table, tag data.
 * Tags sharing one data array share one offset in the file.
 */
export function assembleIccProfile(
  headerFields: IccHeaderFields,
  tags: [string, number[]][],
): Uint8Array {
  const headerSize = 128;
  const tableSize = 4 + tags.length * 12;
  let offset = headerSize + tableSize;
  const entries: number[] = [];
  const body: number[] = [];
  const shared = new Map<number[], { offset: number; length: number }>();
  for (const [name, data] of tags) {
    const existing = shared.get(data);
    if (existing) {
      entries.push(...sig(name), ...u32be(existing.offset), ...u32be(existing.length));
      continue;
    }
    const padded = pad4([...data]);
    shared.set(data, { offset, length: data.length });
    entries.push(...sig(name), ...u32be(offset), ...u32be(data.length));
    body.push(...padded);
    offset += padded.length;
  }
  const size = offset;
  const header = new Array(headerSize).fill(0);
  const put = (at: number, bytes: number[]) => {
    bytes.forEach((b, i) => {
      header[at + i] = b;
    });
  };
  put(0, u32be(size));
  put(4, sig('lcms'));
  put(8, headerFields.version);
  put(12, sig(headerFields.deviceClass));
  put(16, sig(headerFields.colourSpace));
  put(20, sig(headerFields.pcs));
  const now = new Date();
  const dt = [
    now.getUTCFullYear(),
    now.getUTCMonth() + 1,
    now.getUTCDate(),
    now.getUTCHours(),
    now.getUTCMinutes(),
    now.getUTCSeconds(),
  ];
  dt.forEach((v, i) => {
    put(24 + i * 2, [(v >> 8) & 255, v & 255]);
  });
  put(36, sig('acsp'));
  put(40, sig(headerFields.platform ?? 'APPL'));
  put(64, u32be(headerFields.intent ?? 1));
  put(68, s15Fixed16(PCS_ILLUMINANT[0]));
  put(72, s15Fixed16(PCS_ILLUMINANT[1]));
  put(76, s15Fixed16(PCS_ILLUMINANT[2]));
  return new Uint8Array([...header, ...u32be(tags.length), ...entries, ...body]);
}

/** Build a binary ICC v2 matrix RGB profile for a working space. */
export function buildIccProfile(
  spaceId: string,
  options: { intent?: number | undefined; platform?: string | undefined } = {},
): Uint8Array {
  const space = workingSpace(spaceId);
  const matrix = spaceMatrix(space);
  const col = (j: number): [number, number, number] => [
    matrix[0][j] ?? 0,
    matrix[1][j] ?? 0,
    matrix[2][j] ?? 0,
  ];
  return assembleIccProfile(
    {
      version: [0x02, 0x10, 0, 0],
      deviceClass: 'mntr',
      colourSpace: 'RGB ',
      pcs: 'XYZ ',
      platform: options.platform,
      intent: options.intent,
    },
    [
      ['desc', descTag(space.name)],
      ['wtpt', xyzTag(PCS_ILLUMINANT)],
      ['rXYZ', xyzTag(col(0))],
      ['gXYZ', xyzTag(col(1))],
      ['bXYZ', xyzTag(col(2))],
      ['rTRC', curveTag(space.gamma)],
      ['gTRC', curveTag(space.gamma)],
      ['bTRC', curveTag(space.gamma)],
      ['cprt', textTag('Dockflow')],
    ],
  );
}

/** Raw tag data by signature, or null when the tag is absent/junk. */
export function iccTagData(bytes: Uint8Array, wanted: string): Uint8Array | null {
  if (bytes.length < 132 || readSig(bytes, 36) !== 'acsp') return null;
  const size = readU32(bytes, 0);
  if (size > bytes.length || size < 132) return null;
  const count = readU32(bytes, 128);
  if (count > 200 || 132 + count * 12 > size) return null;
  for (let i = 0; i < count; i++) {
    const at = 132 + i * 12;
    if (readSig(bytes, at).trim() !== wanted) continue;
    const offset = readU32(bytes, at + 4);
    const length = readU32(bytes, at + 8);
    if (offset + length > size) return null;
    return bytes.slice(offset, offset + length);
  }
  return null;
}

export interface ParsedIcc {
  size: number;
  version: string;
  deviceClass: string;
  colourSpace: string;
  pcs: string;
  platform: string;
  /** Header rendering intent: 0 perceptual, 1 relative, 2 saturation, 3 absolute. */
  renderingIntent: number;
  name: string | null;
  whitePoint: [number, number, number] | null;
  primaries: Record<string, [number, number, number]>;
  gamma: number | null;
  tags: string[];
  lutTags: string[];
}

const readU32 = (b: Uint8Array, at: number) =>
  (((b[at] ?? 0) << 24) | ((b[at + 1] ?? 0) << 16) | ((b[at + 2] ?? 0) << 8) | (b[at + 3] ?? 0)) >>>
  0;
const readS15 = (b: Uint8Array, at: number) => {
  const v = readU32(b, at);
  return (v > 0x7fffffff ? v - 0x100000000 : v) / 65536;
};
const readSig = (b: Uint8Array, at: number) => dec.decode(b.slice(at, at + 4));

/** Parse an ICC profile; returns null for junk. */
export function parseIccProfile(bytes: Uint8Array): ParsedIcc | null {
  if (bytes.length < 132 || readSig(bytes, 36) !== 'acsp') return null;
  const size = readU32(bytes, 0);
  if (size > bytes.length || size < 132) return null;
  const count = readU32(bytes, 128);
  if (count > 200 || 132 + count * 12 > size) return null;
  const tags: string[] = [];
  const primaries: ParsedIcc['primaries'] = {};
  let name: string | null = null;
  let whitePoint: ParsedIcc['whitePoint'] = null;
  let gamma: number | null = null;
  for (let i = 0; i < count; i++) {
    const at = 132 + i * 12;
    const tag = readSig(bytes, at).trim();
    const offset = readU32(bytes, at + 4);
    const length = readU32(bytes, at + 8);
    if (offset + length > size) return null;
    tags.push(tag);
    const type = readSig(bytes, offset).trim();
    if (type === 'XYZ' && length >= 20) {
      const xyz: [number, number, number] = [
        readS15(bytes, offset + 8),
        readS15(bytes, offset + 12),
        readS15(bytes, offset + 16),
      ];
      if (tag === 'wtpt') whitePoint = xyz;
      else primaries[tag] = xyz;
    } else if (type === 'curv' && length >= 14 && readU32(bytes, offset + 8) === 1) {
      gamma = (((bytes[offset + 12] ?? 0) << 8) | (bytes[offset + 13] ?? 0)) / 256;
    } else if (type === 'desc' && length > 12) {
      const len = readU32(bytes, offset + 8);
      name = dec.decode(bytes.slice(offset + 12, offset + 12 + Math.max(0, len - 1)));
    } else if (type === 'text' && tag === 'desc') {
      name = dec.decode(bytes.slice(offset + 8, offset + length)).replace(/\0.*$/, '');
    } else if (type === 'mluc' && tag === 'desc' && length >= 28) {
      const records = readU32(bytes, offset + 8);
      if (records >= 1) {
        const stringLength = readU32(bytes, offset + 20);
        const stringOffset = readU32(bytes, offset + 24);
        const start = offset + stringOffset;
        if (start + stringLength <= offset + length) {
          let text = '';
          for (let at = start; at + 1 < start + stringLength; at += 2)
            text += String.fromCharCode(((bytes[at] ?? 0) << 8) | (bytes[at + 1] ?? 0));
          name = text.replace(/\0.*$/, '');
        }
      }
    }
  }
  return {
    size,
    version: `${bytes[8]}.${(bytes[9] ?? 0) >> 4}`,
    deviceClass: readSig(bytes, 12).trim(),
    colourSpace: readSig(bytes, 16).trim(),
    pcs: readSig(bytes, 20).trim(),
    platform: readSig(bytes, 40).trim(),
    renderingIntent: readU32(bytes, 64),
    name,
    whitePoint,
    primaries,
    gamma,
    tags,
    lutTags: tags.filter((t) => ['A2B0', 'A2B1', 'A2B2', 'B2A0', 'B2A1', 'B2A2'].includes(t)),
  };
}

// --- JPEG APP2 ICC_PROFILE ---

const ICC_MARKER = enc.encode('ICC_PROFILE\0');

function jpegSegments(jpeg: Uint8Array): { marker: number; start: number; end: number }[] | null {
  if (jpeg.length < 4 || jpeg[0] !== 0xff || jpeg[1] !== 0xd8) return null;
  const segments: { marker: number; start: number; end: number }[] = [];
  let at = 2;
  while (at + 4 <= jpeg.length && jpeg[at] === 0xff) {
    const marker = jpeg[at + 1] ?? 0;
    if (marker === 0xda) break; // SOS: scan data follows
    const length = ((jpeg[at + 2] ?? 0) << 8) | (jpeg[at + 3] ?? 0);
    if (length < 2 || at + 2 + length > jpeg.length) return null;
    segments.push({ marker, start: at, end: at + 2 + length });
    at += 2 + length;
  }
  return segments;
}

const isIccSegment = (jpeg: Uint8Array, seg: { marker: number; start: number }) =>
  seg.marker === 0xe2 && ICC_MARKER.every((b, i) => jpeg[seg.start + 4 + i] === b);

export function extractJpegIcc(jpeg: Uint8Array): Uint8Array | null {
  const segments = jpegSegments(jpeg);
  if (!segments) return null;
  const chunks = segments
    .filter((s) => isIccSegment(jpeg, s))
    .map((s) => ({
      seq: jpeg[s.start + 4 + ICC_MARKER.length],
      data: jpeg.slice(s.start + 4 + ICC_MARKER.length + 2, s.end),
    }))
    .sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
  if (!chunks.length) return null;
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.data.length, 0));
  let at = 0;
  for (const c of chunks) {
    out.set(c.data, at);
    at += c.data.length;
  }
  return out;
}

export function embedJpegIcc(jpeg: Uint8Array, profile: Uint8Array): Uint8Array {
  const stripped = stripJpegIcc(jpeg);
  const maxChunk = 65533 - ICC_MARKER.length - 2;
  const count = Math.ceil(profile.length / maxChunk);
  const parts: Uint8Array[] = [stripped.slice(0, 2)];
  for (let i = 0; i < count; i++) {
    const data = profile.slice(i * maxChunk, (i + 1) * maxChunk);
    const length = data.length + ICC_MARKER.length + 2 + 2;
    parts.push(new Uint8Array([0xff, 0xe2, (length >> 8) & 255, length & 255]));
    parts.push(ICC_MARKER, new Uint8Array([i + 1, count]), data);
  }
  parts.push(stripped.slice(2));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export function stripJpegIcc(jpeg: Uint8Array): Uint8Array {
  const segments = jpegSegments(jpeg);
  if (!segments) return jpeg;
  const drop = segments.filter((s) => isIccSegment(jpeg, s));
  if (!drop.length) return jpeg;
  const parts: Uint8Array[] = [];
  let cursor = 0;
  for (const seg of drop) {
    parts.push(jpeg.slice(cursor, seg.start));
    cursor = seg.end;
  }
  parts.push(jpeg.slice(cursor));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

// --- PNG iCCP (compression injected) ---

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
export function pngCrc(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const b of bytes) crc = (CRC_TABLE[(crc ^ b) & 255] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunks(
  png: Uint8Array,
): { type: string; start: number; dataStart: number; dataEnd: number; end: number }[] | null {
  if (png.length < 8 || png[0] !== 0x89 || png[1] !== 0x50) return null;
  const chunks = [];
  let at = 8;
  while (at + 12 <= png.length) {
    const length = readU32(png, at);
    const type = readSig(png, at + 4);
    if (at + 12 + length > png.length) return null;
    chunks.push({
      type,
      start: at,
      dataStart: at + 8,
      dataEnd: at + 8 + length,
      end: at + 12 + length,
    });
    at += 12 + length;
    if (type === 'IEND') break;
  }
  return chunks;
}

export function extractPngIccCompressed(
  png: Uint8Array,
): { name: string; compressed: Uint8Array } | null {
  const chunk = pngChunks(png)?.find((c) => c.type === 'iCCP');
  if (!chunk) return null;
  const data = png.slice(chunk.dataStart, chunk.dataEnd);
  const nul = data.indexOf(0);
  if (nul < 0 || data[nul + 1] !== 0) return null;
  return { name: dec.decode(data.slice(0, nul)), compressed: data.slice(nul + 2) };
}

export function embedPngIcc(png: Uint8Array, name: string, compressed: Uint8Array): Uint8Array {
  const stripped = stripPngIcc(png);
  const chunks = pngChunks(stripped);
  if (!chunks?.length) return png;
  const data = new Uint8Array([...enc.encode(name.slice(0, 79)), 0, 0, ...compressed]);
  const typeAndData = new Uint8Array([...sig('iCCP'), ...data]);
  const chunk = new Uint8Array([
    ...u32be(data.length),
    ...typeAndData,
    ...u32be(pngCrc(typeAndData)),
  ]);
  const insertAt = chunks[0]?.end ?? 0; // after IHDR
  const out = new Uint8Array(stripped.length + chunk.length);
  out.set(stripped.slice(0, insertAt));
  out.set(chunk, insertAt);
  out.set(stripped.slice(insertAt), insertAt + chunk.length);
  return out;
}

export function stripPngIcc(png: Uint8Array): Uint8Array {
  const drop = pngChunks(png)?.filter((c) => c.type === 'iCCP') ?? [];
  if (!drop.length) return png;
  const parts: Uint8Array[] = [];
  let cursor = 0;
  for (const c of drop) {
    parts.push(png.slice(cursor, c.start));
    cursor = c.end;
  }
  parts.push(png.slice(cursor));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
