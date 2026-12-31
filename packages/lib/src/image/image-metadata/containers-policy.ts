/**
 * Image slice 28 (§43): JPEG/PNG metadata containers, export
 * metadata policies, templates, edit log and provenance manifest.
 */
import { type FileInfo, normaliseFileInfo } from '@dockflow/lib/image/image-metadata/catalogue';
import { buildExifTiff, parseExifTiff } from '@dockflow/lib/image/image-metadata/exif-iptc';
import { buildXmpPacket, parseXmpPacket } from '@dockflow/lib/image/image-metadata/xmp';

const concat = (parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
};

const startsWith = (bytes: Uint8Array, prefix: Uint8Array) =>
  prefix.every((byte, index) => bytes[index] === byte);

export const XMP_JPEG_HEADER = new TextEncoder().encode('http://ns.adobe.com/xap/1.0/\0');
const EXIF_HEADER = new TextEncoder().encode('Exif\0\0');

interface JpegSegment {
  marker: number;
  start: number;
  end: number;
  dataStart: number;
}

/** Walk JPEG segments up to SOS; scan data after SOS is opaque. */
function jpegSegments(bytes: Uint8Array): JpegSegment[] {
  const segments: JpegSegment[] = [];
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return segments;
  let at = 2;
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) break;
    const marker = bytes[at + 1]!;
    if (marker === 0xda) {
      segments.push({ marker, start: at, end: bytes.length, dataStart: at });
      break;
    }
    const length = (bytes[at + 2]! << 8) | bytes[at + 3]!;
    if (length < 2 || at + 2 + length > bytes.length) break;
    segments.push({ marker, start: at, end: at + 2 + length, dataStart: at + 4 });
    at += 2 + length;
  }
  return segments;
}

const isMetadataSegment = (bytes: Uint8Array, segment: JpegSegment) => {
  if (segment.marker === 0xed) return true; // APP13 (Photoshop IRB / IPTC)
  if (segment.marker !== 0xe1) return false; // APP1
  const data = bytes.subarray(segment.dataStart, segment.end);
  return startsWith(data, XMP_JPEG_HEADER) || startsWith(data, EXIF_HEADER);
};

const jpegApp1 = (payload: Uint8Array): Uint8Array => {
  const length = payload.length + 2;
  const out = new Uint8Array(2 + length);
  out.set([0xff, 0xe1, (length >> 8) & 0xff, length & 0xff]);
  out.set(payload, 4);
  return out;
};

/** Embed XMP + EXIF APP1 segments, replacing existing metadata. */
export function embedJpegMetadata(jpeg: Uint8Array, info: FileInfo): Uint8Array {
  const segments = jpegSegments(jpeg);
  if (!segments.length) throw new Error('Not a JPEG file');
  const kept = segments
    .filter((segment) => !isMetadataSegment(jpeg, segment))
    .map((segment) => jpeg.subarray(segment.start, segment.end));
  const xmp = jpegApp1(concat([XMP_JPEG_HEADER, new TextEncoder().encode(buildXmpPacket(info))]));
  const exif = jpegApp1(concat([EXIF_HEADER, buildExifTiff(info)]));
  return concat([jpeg.subarray(0, 2), xmp, exif, ...kept]);
}

/** Extract the File Info record from JPEG XMP (preferred) or EXIF. */
export function extractJpegMetadata(jpeg: Uint8Array): FileInfo | null {
  let exif: FileInfo | null = null;
  for (const segment of jpegSegments(jpeg)) {
    if (segment.marker !== 0xe1) continue;
    const data = jpeg.subarray(segment.dataStart, segment.end);
    if (startsWith(data, XMP_JPEG_HEADER))
      return parseXmpPacket(new TextDecoder().decode(data.subarray(XMP_JPEG_HEADER.length)));
    if (startsWith(data, EXIF_HEADER)) exif = parseExifTiff(data.subarray(EXIF_HEADER.length));
  }
  return exif;
}

/** Remove APP1 XMP/EXIF + APP13 segments; scan data untouched. */
export function stripJpegMetadata(jpeg: Uint8Array): Uint8Array {
  const segments = jpegSegments(jpeg);
  if (!segments.length) return jpeg;
  return concat([
    jpeg.subarray(0, 2),
    ...segments
      .filter((segment) => !isMetadataSegment(jpeg, segment))
      .map((segment) => jpeg.subarray(segment.start, segment.end)),
  ]);
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function pngCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

interface PngChunk {
  type: string;
  start: number;
  end: number;
  dataStart: number;
  dataEnd: number;
}

function pngChunks(bytes: Uint8Array): PngChunk[] {
  const chunks: PngChunk[] = [];
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (!signature.every((byte, index) => bytes[index] === byte)) return chunks;
  let at = 8;
  while (at + 12 <= bytes.length) {
    const length =
      ((bytes[at]! << 24) | (bytes[at + 1]! << 16) | (bytes[at + 2]! << 8) | bytes[at + 3]!) >>> 0;
    const type = new TextDecoder().decode(bytes.subarray(at + 4, at + 8));
    if (at + 12 + length > bytes.length) break;
    chunks.push({
      type,
      start: at,
      end: at + 12 + length,
      dataStart: at + 8,
      dataEnd: at + 8 + length,
    });
    at += 12 + length;
    if (type === 'IEND') break;
  }
  return chunks;
}

const pngChunk = (type: string, data: Uint8Array): Uint8Array => {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, pngCrc32(out.subarray(4, 8 + data.length)));
  return out;
};

const isPngMetadata = (png: Uint8Array, chunk: PngChunk) => {
  if (chunk.type === 'eXIf') return true;
  if (chunk.type !== 'iTXt' && chunk.type !== 'tEXt' && chunk.type !== 'zTXt') return false;
  const keyword = new TextDecoder().decode(
    png.subarray(chunk.dataStart, Math.min(chunk.dataEnd, chunk.dataStart + 32)),
  );
  return keyword.startsWith('XML:com.adobe.xmp') || keyword.startsWith('Keywords');
};

/** Embed XMP iTXt + Keywords tEXt after IHDR, replacing existing. */
export function embedPngMetadata(png: Uint8Array, info: FileInfo): Uint8Array {
  const chunks = pngChunks(png);
  if (!chunks.length) throw new Error('Not a PNG file');
  const record = normaliseFileInfo(info);
  const xmpData = concat([
    new TextEncoder().encode('XML:com.adobe.xmp\0\0\0\0\0'),
    new TextEncoder().encode(buildXmpPacket(record)),
  ]);
  const parts: Uint8Array[] = [png.subarray(0, 8)];
  for (const chunk of chunks) {
    if (isPngMetadata(png, chunk)) continue;
    parts.push(png.subarray(chunk.start, chunk.end));
    if (chunk.type === 'IHDR') {
      parts.push(pngChunk('iTXt', xmpData));
      if (record.keywords.length)
        parts.push(
          pngChunk('tEXt', new TextEncoder().encode(`Keywords\0${record.keywords.join(', ')}`)),
        );
    }
  }
  return concat(parts);
}

/** Extract the File Info record from PNG XMP iTXt. */
export function extractPngMetadata(png: Uint8Array): FileInfo | null {
  for (const chunk of pngChunks(png)) {
    if (chunk.type !== 'iTXt') continue;
    const data = png.subarray(chunk.dataStart, chunk.dataEnd);
    const keywordEnd = data.indexOf(0);
    const keyword = new TextDecoder().decode(data.subarray(0, keywordEnd));
    if (keyword !== 'XML:com.adobe.xmp') continue;
    // iTXt: keyword\0 compressionFlag compressionMethod language\0 translated\0 text
    let at = keywordEnd + 3;
    at = data.indexOf(0, at) + 1;
    at = data.indexOf(0, at) + 1;
    return parseXmpPacket(new TextDecoder().decode(data.subarray(at)));
  }
  return null;
}

/** Remove PNG text/eXIf metadata chunks. */
export function stripPngMetadata(png: Uint8Array): Uint8Array {
  const chunks = pngChunks(png);
  if (!chunks.length) return png;
  return concat([
    png.subarray(0, 8),
    ...chunks
      .filter((chunk) => !isPngMetadata(png, chunk))
      .map((chunk) => png.subarray(chunk.start, chunk.end)),
  ]);
}

export type MetadataPolicy = 'none' | 'copyright' | 'contact' | 'all';

const COPYRIGHT_FIELDS: (keyof FileInfo)[] = [
  'author',
  'copyrightStatus',
  'copyrightNotice',
  'copyrightUrl',
  'credit',
  'source',
];
const CONTACT_FIELDS: (keyof FileInfo)[] = [
  'contactEmail',
  'contactPhone',
  'contactAddress',
  'contactCity',
  'contactPostalCode',
  'contactCountry',
];

/** Fields kept under an export metadata policy (Export As semantics). */
export function applyMetadataPolicy(info: FileInfo, policy: MetadataPolicy): FileInfo {
  const record = normaliseFileInfo(info);
  if (policy === 'all') return record;
  const kept: Partial<FileInfo> = { keywords: [] };
  if (policy === 'none') return normaliseFileInfo(kept);
  for (const field of COPYRIGHT_FIELDS) (kept as Record<string, unknown>)[field] = record[field];
  if (policy === 'contact')
    for (const field of CONTACT_FIELDS) (kept as Record<string, unknown>)[field] = record[field];
  return normaliseFileInfo(kept);
}

export function policyKeptFields(info: FileInfo, policy: MetadataPolicy): string[] {
  const filtered = applyMetadataPolicy(info, policy);
  return Object.entries(filtered)
    .filter(([, value]) =>
      Array.isArray(value) ? value.length > 0 : value !== undefined && value !== 0,
    )
    .filter(([field]) => field !== 'copyrightStatus' || filtered.copyrightStatus !== 'unknown')
    .map(([field]) => field);
}

/** Apply a metadata template: non-empty template fields win,
 * keywords append (deduped) or replace. */
export function applyMetadataTemplate(
  info: FileInfo,
  template: Partial<FileInfo>,
  keywordMode: 'append' | 'replace' = 'append',
): FileInfo {
  const base = normaliseFileInfo(info);
  const overlay = normaliseFileInfo({ ...template, keywords: template.keywords ?? [] });
  const merged: Record<string, unknown> = { ...base };
  for (const [field, value] of Object.entries(overlay)) {
    if (field === 'keywords' || field === 'copyrightStatus' || field === 'rating') continue;
    if (value !== undefined) merged[field] = value;
  }
  if (overlay.copyrightStatus !== 'unknown') merged.copyrightStatus = overlay.copyrightStatus;
  if (overlay.rating) merged.rating = overlay.rating;
  merged.keywords =
    keywordMode === 'replace' && overlay.keywords.length
      ? overlay.keywords
      : [...base.keywords, ...overlay.keywords];
  return normaliseFileInfo(merged as Partial<FileInfo>);
}

/** Edit-log lines for File Info history (session or detailed). */
export function editLogLines(
  entries: { at: string; action: string }[],
  detail: 'session' | 'detailed',
): string[] {
  if (detail === 'detailed') return entries.map((entry) => `${entry.at} ${entry.action}`);
  const sessions = new Map<string, number>();
  for (const entry of entries) {
    const day = entry.at.slice(0, 10);
    sessions.set(day, (sessions.get(day) ?? 0) + 1);
  }
  return [...sessions.entries()].map(([day, count]) => `${day} session: ${count} edits`);
}

const fnv1a = (text: string, seed = 0x811c9dc5): string => {
  let hash = seed;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
};

export interface ProvenanceManifest {
  assertions: { label: string; value: string; hash: string }[];
  chainHash: string;
}

/** Hash-chained provenance assertions (local manifest, not C2PA). */
export function provenanceManifest(
  info: FileInfo,
  editLog: { at: string; action: string }[],
): ProvenanceManifest {
  const record = normaliseFileInfo(info);
  const raw: [string, string][] = [
    ['title', record.title ?? ''],
    ['creator', record.author ?? ''],
    ['created', record.createdAt ?? ''],
    ['software', record.software ?? 'Dockflow'],
    ['edits', String(editLog.length)],
    ['last-edit', editLog.at(-1)?.action ?? ''],
  ];
  let previous = 'genesis';
  const assertions = raw.map(([label, value]) => {
    const hash = fnv1a(`${previous}|${label}|${value}`);
    previous = hash;
    return { label, value, hash };
  });
  return { assertions, chainHash: previous };
}

/** Recompute the chain; any tampered assertion breaks verification. */
export function verifyProvenanceManifest(manifest: ProvenanceManifest): boolean {
  let previous = 'genesis';
  for (const assertion of manifest.assertions) {
    if (fnv1a(`${previous}|${assertion.label}|${assertion.value}`) !== assertion.hash) return false;
    previous = assertion.hash;
  }
  return previous === manifest.chainHash;
}
