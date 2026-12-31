/**
 * ICC profile containers beyond JPEG APP2 / PNG iCCP (PLAN 27):
 * PSD/PSB image resource 1039, TIFF tag 34675 (classic + BigTIFF),
 * WebP ICCP chunk (VP8X synthesised for simple files) and AVIF/HEIC
 * `colr`/`prof` property associated to the primary item via `ipma`
 * (HEIF and AVIF share the ISOBMFF property mechanism). JPEG XL
 * carries its profile in the codestream metadata, not a container
 * box, so pure container surgery refuses it by name and the server
 * embeds/extracts through ffmpeg/libjxl instead.
 * Pure byte surgery: pixel data and unrelated metadata stay
 * byte-identical; formats that cannot carry a profile refuse by name.
 */
import type { AuthoredProfileId, WorkingSpaceId } from '@dockflow/lib/image/image-colour/catalogue';
import {
  embedJpegIcc,
  extractJpegIcc,
  parseIccProfile,
  stripJpegIcc,
} from '@dockflow/lib/image/image-colour/icc';
import {
  type RecognisedIccProfile,
  recognisedIccProfile,
} from '@dockflow/lib/image/image-colour/profiles';

export type IccContainerFormat = 'jpeg' | 'psd' | 'psb' | 'tiff' | 'webp' | 'avif' | 'heic';

export const ICC_CONTAINER_FORMATS: readonly IccContainerFormat[] = [
  'jpeg',
  'psd',
  'psb',
  'tiff',
  'webp',
  'avif',
  'heic',
];

/** Formats whose container has no ICC carrier; embedding refuses by name. */
const NO_ICC_CARRIER: Record<string, string> = {
  gif: 'GIF has no ICC profile chunk',
  bmp: 'BMP has no ICC profile field',
  tga: 'TGA has no ICC profile field',
  ico: 'ICO has no ICC profile field',
  wbmp: 'WBMP has no ICC profile field',
  ppm: 'PNM has no ICC profile field',
  pgm: 'PNM has no ICC profile field',
  pbm: 'PNM has no ICC profile field',
  pam: 'PNM has no ICC profile field',
  exr: 'OpenEXR carries chromaticities, not an ICC profile',
  hdr: 'Radiance HDR carries primaries, not an ICC profile',
  cineon: 'Cineon has no ICC profile field',
  dpx: 'DPX has no ICC profile field',
  pcx: 'PCX has no ICC profile field',
  sgi: 'SGI has no ICC profile field',
  iff: 'IFF ILBM has no ICC profile chunk',
  jxl: 'JPEG XL carries its ICC profile in codestream metadata, not a container box; the server embeds it through ffmpeg/libjxl',
};

const ascii = (bytes: Uint8Array, at: number, length: number) =>
  String.fromCharCode(...bytes.slice(at, at + length));
const u16be = (b: Uint8Array, at: number) => ((b[at] ?? 0) << 8) | (b[at + 1] ?? 0);
const u32be = (b: Uint8Array, at: number) =>
  (((b[at] ?? 0) << 24) | ((b[at + 1] ?? 0) << 16) | ((b[at + 2] ?? 0) << 8) | (b[at + 3] ?? 0)) >>>
  0;
const u32le = (b: Uint8Array, at: number) =>
  (((b[at + 3] ?? 0) << 24) | ((b[at + 2] ?? 0) << 16) | ((b[at + 1] ?? 0) << 8) | (b[at] ?? 0)) >>>
  0;
const putU32be = (out: number[], v: number) =>
  out.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
const putU32le = (out: number[], v: number) =>
  out.push(v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255);
const concat = (parts: Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
};
const refuse = (format: string, reason: string): never => {
  throw new Error(`ICC profile embed refused for ${format.toUpperCase()}: ${reason}.`);
};

/** Working-space id an embedded profile names, when Dockflow authors it. */
export function recognisedIccSpaceId(profile: Uint8Array): WorkingSpaceId | null {
  const recognised = recognisedIccProfile(profile);
  // Custom RGB is authored/recognised but not a document working
  // space, so it never declares itself as the document space.
  return recognised?.kind === 'rgb' && recognised.id !== 'dockflow-custom-rgb'
    ? (recognised.id as WorkingSpaceId)
    : null;
}

export type ProfileOnOpenAction = 'use-embedded' | 'convert' | 'assign' | 'discard';

export interface ProfileOnOpenPlan {
  action: ProfileOnOpenAction;
  /** Space the opened document declares. */
  documentSpaceId: WorkingSpaceId;
  /** Convert pixels from this RGB space into the working space, when set. */
  convertFromSpaceId: WorkingSpaceId | null;
  /** Convert pixels from this authored CMYK/gray profile, when set. */
  convertFromProfileId: AuthoredProfileId | null;
  /** Colour mode the opened document declares, when the profile sets it. */
  documentMode: 'cmyk' | 'grayscale' | null;
  mismatch: boolean;
  note: string;
}

/**
 * Missing/mismatched-profile decision on open (Photoshop dialog flow):
 * no profile assigns the working space, a recognised embedded profile
 * is used by default, and an explicit choice converts pixels to the
 * working space, assigns it over the values, or discards the profile.
 * Recognised authored CMYK/gray profiles convert through their LUTs
 * and declare their colour mode when used embedded. Converting from
 * an unrecognised profile refuses by name — Dockflow only converts
 * through profiles it authored.
 */
export function planProfileOnOpen(input: {
  embeddedName: string | null;
  recognisedSpaceId: WorkingSpaceId | null;
  recognisedProfile?: RecognisedIccProfile | null | undefined;
  workingSpaceId: WorkingSpaceId;
  action?: ProfileOnOpenAction | undefined;
}): ProfileOnOpenPlan {
  const { embeddedName, recognisedSpaceId, workingSpaceId } = input;
  const recognised =
    input.recognisedProfile ??
    (recognisedSpaceId
      ? { kind: 'rgb' as const, id: recognisedSpaceId, name: embeddedName ?? recognisedSpaceId }
      : null);
  const base = { convertFromProfileId: null, documentMode: null } as const;
  if (!embeddedName)
    return {
      ...base,
      action: 'assign',
      documentSpaceId: workingSpaceId,
      convertFromSpaceId: null,
      mismatch: false,
      note: 'No embedded profile; working space assigned.',
    };
  const mismatch = recognisedSpaceId !== workingSpaceId;
  const action = input.action ?? 'use-embedded';
  if (action === 'convert') {
    if (!recognised)
      throw new Error(
        `Convert to working space refused: embedded profile "${embeddedName}" is not a Dockflow-authored profile, so its colour behaviour is unknown. Use embedded, assign or discard instead.`,
      );
    if (recognised.kind !== 'rgb' || recognised.id === 'dockflow-custom-rgb')
      return {
        action,
        documentSpaceId: workingSpaceId,
        convertFromSpaceId: null,
        convertFromProfileId: recognised.id,
        documentMode: null,
        mismatch: true,
        note:
          recognised.kind === 'rgb'
            ? `Converted from ${embeddedName} to the working space through its own primaries/TRC tags.`
            : `Converted from ${embeddedName} to the working space through its authored LUT` +
              (recognised.kind === 'cmyk'
                ? '; the CMYK separation is recovered from the RGB backing store.'
                : '.'),
      };
    return {
      ...base,
      action,
      documentSpaceId: workingSpaceId,
      convertFromSpaceId: recognisedSpaceId === workingSpaceId ? null : recognisedSpaceId,
      mismatch,
      note: `Converted from ${embeddedName} to the working space.`,
    };
  }
  if (action === 'assign' || action === 'discard')
    return {
      ...base,
      action,
      documentSpaceId: workingSpaceId,
      convertFromSpaceId: null,
      mismatch,
      note:
        action === 'assign'
          ? `Working space assigned over embedded ${embeddedName}; pixel values unchanged.`
          : `Embedded profile ${embeddedName} discarded; working space assumed.`,
    };
  return {
    action,
    documentSpaceId: recognisedSpaceId ?? workingSpaceId,
    convertFromSpaceId: null,
    convertFromProfileId: null,
    documentMode:
      recognised?.kind === 'cmyk' ? 'cmyk' : recognised?.kind === 'gray' ? 'grayscale' : null,
    mismatch,
    note: recognised
      ? recognised.kind === 'rgb'
        ? `Embedded profile ${embeddedName} used as the document space.`
        : `Embedded profile ${embeddedName} used; document declares ${recognised.kind === 'cmyk' ? 'CMYK' : 'grayscale'} mode over its RGB backing store.`
      : `Embedded profile ${embeddedName} preserved by name; pixels assumed to be in the working space until converted or assigned.`,
  };
}

/** Container format sniffed from magic bytes, for profile extraction. */
export function sniffIccContainer(
  bytes: Uint8Array,
): IccContainerFormat | 'png' | 'jxl' | 'icc' | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'jpeg';
  if (bytes[0] === 137 && bytes[1] === 80) return 'png';
  if (ascii(bytes, 0, 4) === '8BPS') return bytes[5] === 2 ? 'psb' : 'psd';
  if (
    (ascii(bytes, 0, 2) === 'II' && (bytes[2] === 42 || bytes[2] === 43)) ||
    (ascii(bytes, 0, 2) === 'MM' && (bytes[3] === 42 || bytes[3] === 43))
  )
    return 'tiff';
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') return 'webp';
  if (ascii(bytes, 4, 4) === 'ftyp' && ['avif', 'avis', 'avio'].includes(ascii(bytes, 8, 4)))
    return 'avif';
  if (
    ascii(bytes, 4, 4) === 'ftyp' &&
    ['heic', 'heix', 'hevc', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'mif2', 'msf1'].includes(
      ascii(bytes, 8, 4),
    )
  )
    return 'heic';
  if (
    (bytes[0] === 0xff && bytes[1] === 0x0a) ||
    ascii(bytes, 4, 4) === 'JXL ' ||
    ascii(bytes, 4, 4) === 'jxlc' ||
    ascii(bytes, 4, 4) === 'jxlp'
  )
    return 'jxl';
  if (parseIccProfile(bytes)) return 'icc';
  return null;
}

export function embedIccInContainer(
  format: string,
  bytes: Uint8Array,
  profile: Uint8Array,
): Uint8Array {
  switch (format) {
    case 'jpeg':
      return embedJpegIcc(bytes, profile);
    case 'psd':
    case 'psb':
      return embedPsdIcc(bytes, profile);
    case 'tiff':
      return embedTiffIcc(bytes, profile);
    case 'webp':
      return embedWebpIcc(bytes, profile);
    case 'avif':
    case 'heic':
      return embedIsobmffIcc(format, bytes, profile);
    default:
      return refuse(format, NO_ICC_CARRIER[format] ?? 'no ICC carrier is implemented for it');
  }
}

export function extractIccFromContainer(format: string, bytes: Uint8Array): Uint8Array | null {
  switch (format) {
    case 'jpeg':
      return extractJpegIcc(bytes);
    case 'psd':
    case 'psb':
      return extractPsdIcc(bytes);
    case 'tiff':
      return extractTiffIcc(bytes);
    case 'webp':
      return extractWebpIcc(bytes);
    case 'avif':
    case 'heic':
      return extractIsobmffIcc(bytes);
    default:
      return null;
  }
}

export function stripIccFromContainer(format: string, bytes: Uint8Array): Uint8Array {
  switch (format) {
    case 'jpeg':
      return stripJpegIcc(bytes);
    case 'psd':
    case 'psb':
      return stripPsdIcc(bytes);
    case 'tiff':
      return stripTiffIcc(bytes);
    case 'webp':
      return stripWebpIcc(bytes);
    case 'avif':
    case 'heic':
      return stripIsobmffIcc(format, bytes);
    default:
      return bytes;
  }
}

// --- PSD/PSB image resource 1039 -------------------------------------------

interface PsdResources {
  sectionStart: number;
  sectionEnd: number;
  blocks: { id: number; start: number; dataStart: number; dataEnd: number; end: number }[];
}

function psdResources(bytes: Uint8Array): PsdResources | null {
  if (ascii(bytes, 0, 4) !== '8BPS' || bytes.length < 34) return null;
  const colourModeLength = u32be(bytes, 26);
  const lengthAt = 30 + colourModeLength;
  if (lengthAt + 4 > bytes.length) return null;
  const sectionStart = lengthAt + 4;
  const sectionEnd = sectionStart + u32be(bytes, lengthAt);
  if (sectionEnd > bytes.length) return null;
  const blocks: PsdResources['blocks'] = [];
  let at = sectionStart;
  while (at + 7 <= sectionEnd) {
    const signature = ascii(bytes, at, 4);
    if (signature !== '8BIM' && signature !== 'PHUT' && signature !== 'MeSa') return null;
    const id = u16be(bytes, at + 4);
    const nameLength = bytes[at + 6] ?? 0;
    // Pascal name padded so name field (length byte + name) is even.
    const nameField = nameLength + 1 + ((nameLength + 1) % 2);
    const sizeAt = at + 6 + nameField;
    if (sizeAt + 4 > sectionEnd) return null;
    const size = u32be(bytes, sizeAt);
    const dataStart = sizeAt + 4;
    const dataEnd = dataStart + size;
    if (dataEnd > sectionEnd) return null;
    const end = dataEnd + (size % 2);
    blocks.push({ id, start: at, dataStart, dataEnd, end });
    at = end;
  }
  if (at !== sectionEnd) return null;
  return { sectionStart, sectionEnd, blocks };
}

function psdIccBlock(profile: Uint8Array): Uint8Array<ArrayBuffer> {
  const head: number[] = [...new TextEncoder().encode('8BIM'), 0x04, 0x0f, 0, 0];
  putU32be(head, profile.length);
  return concat([
    new Uint8Array(head),
    profile,
    ...(profile.length % 2 ? [new Uint8Array([0])] : []),
  ]);
}

function rebuildPsdResources(bytes: Uint8Array, section: Uint8Array): Uint8Array {
  const parsed = psdResources(bytes);
  if (!parsed) return refuse('psd', 'image resources section is malformed');
  const length: number[] = [];
  putU32be(length, section.length);
  return concat([
    bytes.slice(0, parsed.sectionStart - 4),
    new Uint8Array(length),
    section,
    bytes.slice(parsed.sectionEnd),
  ]);
}

export function extractPsdIcc(bytes: Uint8Array): Uint8Array | null {
  const parsed = psdResources(bytes);
  const block = parsed?.blocks.find((b) => b.id === 1039);
  return block ? bytes.slice(block.dataStart, block.dataEnd) : null;
}

export function embedPsdIcc(bytes: Uint8Array, profile: Uint8Array): Uint8Array {
  const parsed = psdResources(bytes);
  if (!parsed) return refuse('psd', 'image resources section is malformed');
  const parts = parsed.blocks.filter((b) => b.id !== 1039).map((b) => bytes.slice(b.start, b.end));
  parts.push(psdIccBlock(profile));
  return rebuildPsdResources(bytes, concat(parts));
}

export function stripPsdIcc(bytes: Uint8Array): Uint8Array {
  const parsed = psdResources(bytes);
  if (!parsed?.blocks.some((b) => b.id === 1039)) return bytes;
  return rebuildPsdResources(
    bytes,
    concat(parsed.blocks.filter((b) => b.id !== 1039).map((b) => bytes.slice(b.start, b.end))),
  );
}

// --- TIFF tag 34675 (classic + BigTIFF) ------------------------------------
// Embedding appends a fresh first IFD (plus the profile) at EOF and
// repoints the header at it, so every strip/tile/sub-IFD offset in the
// original file stays valid untouched. The superseded IFD bytes remain
// as dead space, which TIFF readers ignore.

interface TiffLayout {
  little: boolean;
  big: boolean;
  headerSize: number;
  entrySize: number;
  valueSize: number;
  firstIfd: number;
}

function tiffLayout(bytes: Uint8Array): TiffLayout | null {
  const order = ascii(bytes, 0, 2);
  if (order !== 'II' && order !== 'MM') return null;
  const little = order === 'II';
  const u16 = (at: number) =>
    little ? (bytes[at] ?? 0) | ((bytes[at + 1] ?? 0) << 8) : u16be(bytes, at);
  const magic = u16(2);
  if (magic !== 42 && magic !== 43) return null;
  const big = magic === 43;
  const readOffset = (at: number) => {
    if (!big) return little ? u32le(bytes, at) : u32be(bytes, at);
    let value = 0;
    for (let i = 0; i < 8; i++) value += (bytes[at + (little ? i : 7 - i)] ?? 0) * 2 ** (8 * i);
    return value;
  };
  return {
    little,
    big,
    headerSize: big ? 16 : 8,
    entrySize: big ? 20 : 12,
    valueSize: big ? 8 : 4,
    firstIfd: readOffset(big ? 8 : 4),
  };
}

interface TiffEntry {
  tag: number;
  type: number;
  count: number;
  /** Raw value/offset field, preserved verbatim for untouched tags. */
  valueField: Uint8Array;
}

function tiffEntries(
  bytes: Uint8Array,
  layout: TiffLayout,
): { entries: TiffEntry[]; nextIfd: number } | null {
  const { little, big, entrySize, valueSize, firstIfd } = layout;
  const u16 = (at: number) =>
    little ? (bytes[at] ?? 0) | ((bytes[at + 1] ?? 0) << 8) : u16be(bytes, at);
  const readCount = (at: number) => {
    if (!big) return little ? u32le(bytes, at) : u32be(bytes, at);
    let value = 0;
    for (let i = 0; i < 8; i++) value += (bytes[at + (little ? i : 7 - i)] ?? 0) * 2 ** (8 * i);
    return value;
  };
  const countSize = big ? 8 : 2; // classic IFD entry count is a SHORT
  if (firstIfd + countSize > bytes.length) return null;
  const count = big ? readCount(firstIfd) : u16(firstIfd);
  const entriesAt = firstIfd + countSize;
  const nextAt = entriesAt + count * entrySize;
  if (count > 4096 || nextAt + valueSize > bytes.length) return null;
  const entries: TiffEntry[] = [];
  for (let i = 0; i < count; i++) {
    const at = entriesAt + i * entrySize;
    entries.push({
      tag: u16(at),
      type: u16(at + 2),
      count: readCount(at + 4),
      valueField: bytes.slice(at + 4 + (big ? 8 : 4), at + entrySize),
    });
  }
  return { entries, nextIfd: readCount(nextAt) };
}

function tiffOffsetValue(layout: TiffLayout, entry: TiffEntry): number {
  let value = 0;
  for (let i = 0; i < layout.valueSize; i++)
    value += (entry.valueField[layout.little ? i : layout.valueSize - 1 - i] ?? 0) * 2 ** (8 * i);
  return value;
}

export function extractTiffIcc(bytes: Uint8Array): Uint8Array | null {
  const layout = tiffLayout(bytes);
  if (!layout) return null;
  const parsed = tiffEntries(bytes, layout);
  const entry = parsed?.entries.find((e) => e.tag === 34675);
  if (!entry || (entry.type !== 7 && entry.type !== 1) || entry.count === 0) return null;
  if (entry.count <= layout.valueSize) return entry.valueField.slice(0, entry.count);
  const at = tiffOffsetValue(layout, entry);
  return at + entry.count <= bytes.length ? bytes.slice(at, at + entry.count) : null;
}

function rebuildTiffFirstIfd(bytes: Uint8Array, profile: Uint8Array | null): Uint8Array {
  const layout = tiffLayout(bytes);
  if (!layout) return refuse('tiff', 'header is not a readable TIFF');
  const parsed = tiffEntries(bytes, layout);
  if (!parsed) return refuse('tiff', 'first IFD is malformed');
  const { little, big, entrySize, valueSize } = layout;
  const countSize = big ? 8 : 2;
  const entries = parsed.entries.filter((e) => e.tag !== 34675);
  const base = bytes.length + (bytes.length % 2);
  const profileAt = base;
  const ifdAt = profileAt + (profile ? profile.length + (profile.length % 2) : 0);
  if (profile) {
    const valueField = new Uint8Array(valueSize);
    const writeOffset = (field: Uint8Array, value: number) => {
      for (let i = 0; i < valueSize; i++)
        field[little ? i : valueSize - 1 - i] = Math.floor(value / 2 ** (8 * i)) & 255;
    };
    if (profile.length <= valueSize) valueField.set(profile);
    else writeOffset(valueField, profileAt);
    entries.push({ tag: 34675, type: 7, count: profile.length, valueField });
  }
  entries.sort((a, b) => a.tag - b.tag);
  const writeInt = (out: Uint8Array, at: number, value: number, size: number) => {
    for (let i = 0; i < size; i++)
      out[at + (little ? i : size - 1 - i)] = Math.floor(value / 2 ** (8 * i)) & 255;
  };
  const ifd = new Uint8Array(countSize + entries.length * entrySize + valueSize);
  writeInt(ifd, 0, entries.length, countSize);
  entries.forEach((entry, i) => {
    const at = countSize + i * entrySize;
    writeInt(ifd, at, entry.tag, 2);
    writeInt(ifd, at + 2, entry.type, 2);
    writeInt(ifd, at + 4, entry.count, big ? 8 : 4);
    ifd.set(entry.valueField, at + 4 + (big ? 8 : 4));
  });
  writeInt(ifd, countSize + entries.length * entrySize, parsed.nextIfd, valueSize);
  const out = concat([
    bytes,
    ...(bytes.length % 2 ? [new Uint8Array([0])] : []),
    ...(profile ? [profile, ...(profile.length % 2 ? [new Uint8Array([0])] : [])] : []),
    ifd,
  ]);
  writeInt(out, big ? 8 : 4, ifdAt, valueSize);
  return out;
}

export function embedTiffIcc(bytes: Uint8Array, profile: Uint8Array): Uint8Array {
  return rebuildTiffFirstIfd(bytes, profile);
}

export function stripTiffIcc(bytes: Uint8Array): Uint8Array {
  return extractTiffIcc(bytes) ? rebuildTiffFirstIfd(bytes, null) : bytes;
}

// --- WebP ICCP chunk ---------------------------------------------------------

interface WebpChunk {
  type: string;
  dataStart: number;
  dataEnd: number;
  end: number;
}

function webpChunks(bytes: Uint8Array): WebpChunk[] | null {
  if (ascii(bytes, 0, 4) !== 'RIFF' || ascii(bytes, 8, 4) !== 'WEBP') return null;
  const chunks: WebpChunk[] = [];
  let at = 12;
  while (at + 8 <= bytes.length) {
    const size = u32le(bytes, at + 4);
    const dataStart = at + 8;
    const dataEnd = dataStart + size;
    if (dataEnd > bytes.length) return null;
    chunks.push({ type: ascii(bytes, at, 4), dataStart, dataEnd, end: dataEnd + (size % 2) });
    at = dataEnd + (size % 2);
  }
  return at === bytes.length || at === bytes.length + 1 ? chunks : null;
}

function webpChunk(type: string, data: Uint8Array): Uint8Array {
  const head: number[] = [...new TextEncoder().encode(type)];
  putU32le(head, data.length);
  return concat([new Uint8Array(head), data, ...(data.length % 2 ? [new Uint8Array([0])] : [])]);
}

function rebuildWebp(chunks: Uint8Array[]): Uint8Array {
  const body = concat(chunks);
  const head: number[] = [...new TextEncoder().encode('RIFF')];
  putU32le(head, body.length + 4);
  head.push(...new TextEncoder().encode('WEBP'));
  return concat([new Uint8Array(head), body]);
}

export function extractWebpIcc(bytes: Uint8Array): Uint8Array | null {
  const chunk = webpChunks(bytes)?.find((c) => c.type === 'ICCP');
  return chunk ? bytes.slice(chunk.dataStart, chunk.dataEnd) : null;
}

function webpCanvas(
  bytes: Uint8Array,
  chunk: WebpChunk,
): { width: number; height: number; alpha: boolean } {
  const d = chunk.dataStart;
  if (chunk.type === 'VP8L') {
    if (bytes[d] !== 0x2f) return refuse('webp', 'VP8L signature is missing');
    const bits = u32le(bytes, d + 1);
    return {
      width: (bits & 0x3fff) + 1,
      height: ((bits >> 14) & 0x3fff) + 1,
      alpha: ((bits >> 28) & 1) === 1,
    };
  }
  if (chunk.type === 'VP8 ') {
    // Frame tag (3) + start code 9d 01 2a + scale/dimensions (2+2).
    if (bytes[d + 3] !== 0x9d || bytes[d + 4] !== 0x01 || bytes[d + 5] !== 0x2a)
      return refuse('webp', 'VP8 start code is missing');
    const u16le = (at: number) => (bytes[at] ?? 0) | ((bytes[at + 1] ?? 0) << 8);
    return { width: u16le(d + 6) & 0x3fff, height: u16le(d + 8) & 0x3fff, alpha: false };
  }
  return refuse('webp', `simple ${chunk.type} file has no canvas to declare in VP8X`);
}

export function embedWebpIcc(bytes: Uint8Array, profile: Uint8Array): Uint8Array {
  const parsed = webpChunks(bytes);
  if (!parsed?.length) return refuse('webp', 'RIFF chunk table is malformed');
  const kept = parsed.filter((c) => c.type !== 'ICCP');
  const iccp = webpChunk('ICCP', profile);
  const vp8x = kept.find((c) => c.type === 'VP8X');
  if (vp8x) {
    const data = bytes.slice(vp8x.dataStart, vp8x.dataEnd);
    data[0] = (data[0] ?? 0) | 0x20; // ICC profile flag
    return rebuildWebp(
      kept.flatMap((c) =>
        c === vp8x ? [webpChunk('VP8X', data), iccp] : [bytes.slice(c.dataStart - 8, c.end)],
      ),
    );
  }
  const first = kept[0]!;
  const canvas = webpCanvas(bytes, first);
  const alpha = canvas.alpha || kept.some((c) => c.type === 'ALPH');
  const vp8xData = new Uint8Array(10);
  vp8xData[0] = 0x20 | (alpha ? 0x10 : 0);
  const put24le = (at: number, v: number) => {
    vp8xData[at] = v & 255;
    vp8xData[at + 1] = (v >>> 8) & 255;
    vp8xData[at + 2] = (v >>> 16) & 255;
  };
  put24le(4, canvas.width - 1);
  put24le(7, canvas.height - 1);
  return rebuildWebp([
    webpChunk('VP8X', vp8xData),
    iccp,
    ...kept.map((c) => bytes.slice(c.dataStart - 8, c.end)),
  ]);
}

export function stripWebpIcc(bytes: Uint8Array): Uint8Array {
  const parsed = webpChunks(bytes);
  if (!parsed?.some((c) => c.type === 'ICCP')) return bytes;
  return rebuildWebp(
    parsed
      .filter((c) => c.type !== 'ICCP')
      .map((c) => {
        if (c.type !== 'VP8X') return bytes.slice(c.dataStart - 8, c.end);
        const data = bytes.slice(c.dataStart, c.dataEnd);
        data[0] = (data[0] ?? 0) & ~0x20;
        return webpChunk('VP8X', data);
      }),
  );
}

// --- AVIF/HEIC colr/prof property (ISOBMFF) ----------------------------------

interface Box {
  type: string;
  start: number;
  headerSize: number;
  end: number;
}

function boxes(bytes: Uint8Array, start: number, end: number): Box[] | null {
  const out: Box[] = [];
  let at = start;
  while (at + 8 <= end) {
    let size = u32be(bytes, at);
    let headerSize = 8;
    if (size === 1) {
      if (at + 16 > end) return null;
      size = u32be(bytes, at + 8) * 2 ** 32 + u32be(bytes, at + 12);
      headerSize = 16;
    } else if (size === 0) size = end - at;
    if (size < headerSize || at + size > end) return null;
    out.push({ type: ascii(bytes, at + 4, 4), start: at, headerSize, end: at + size });
    at += size;
  }
  return at === end ? out : null;
}

function makeBox(type: string, payload: Uint8Array): Uint8Array {
  const head: number[] = [];
  putU32be(head, payload.length + 8);
  head.push(...new TextEncoder().encode(type));
  return concat([new Uint8Array(head), payload]);
}

const boxPayload = (bytes: Uint8Array, box: Box) =>
  bytes.slice(box.start + box.headerSize, box.end);
const childBoxes = (bytes: Uint8Array, box: Box, fullBox = false) =>
  boxes(bytes, box.start + box.headerSize + (fullBox ? 4 : 0), box.end);

interface IpmaEntry {
  itemId: number;
  associations: { index: number; essential: boolean }[];
}
interface Ipma {
  version: number;
  flags: number;
  entries: IpmaEntry[];
}

function parseIpma(payload: Uint8Array): Ipma | null {
  if (payload.length < 8) return null;
  const version = payload[0] ?? 0;
  const flags = ((payload[1] ?? 0) << 16) | ((payload[2] ?? 0) << 8) | (payload[3] ?? 0);
  const entryCount = u32be(payload, 4);
  let at = 8;
  const entries: IpmaEntry[] = [];
  for (let i = 0; i < entryCount; i++) {
    const idSize = version < 1 ? 2 : 4;
    if (at + idSize + 1 > payload.length) return null;
    const itemId = version < 1 ? u16be(payload, at) : u32be(payload, at);
    at += idSize;
    const count = payload[at] ?? 0;
    at += 1;
    const associations: IpmaEntry['associations'] = [];
    for (let j = 0; j < count; j++) {
      if (flags & 1) {
        if (at + 2 > payload.length) return null;
        const value = u16be(payload, at);
        associations.push({ index: value & 0x7fff, essential: (value & 0x8000) !== 0 });
        at += 2;
      } else {
        if (at + 1 > payload.length) return null;
        const value = payload[at] ?? 0;
        associations.push({ index: value & 0x7f, essential: (value & 0x80) !== 0 });
        at += 1;
      }
    }
    entries.push({ itemId, associations });
  }
  return { version, flags, entries };
}

function encodeIpma(ipma: Ipma): Uint8Array {
  const wide =
    (ipma.flags & 1) === 1 || ipma.entries.some((e) => e.associations.some((a) => a.index > 0x7f));
  const out: number[] = [
    ipma.version,
    (ipma.flags >> 16) & 255,
    (ipma.flags >> 8) & 255,
    (ipma.flags & 1) | (wide ? 1 : 0),
  ];
  putU32be(out, ipma.entries.length);
  for (const entry of ipma.entries) {
    if (ipma.version < 1) out.push((entry.itemId >> 8) & 255, entry.itemId & 255);
    else putU32be(out, entry.itemId);
    out.push(entry.associations.length);
    for (const assoc of entry.associations) {
      if (wide) {
        const value = assoc.index | (assoc.essential ? 0x8000 : 0);
        out.push((value >> 8) & 255, value & 255);
      } else out.push(assoc.index | (assoc.essential ? 0x80 : 0));
    }
  }
  return makeBox('ipma', new Uint8Array(out));
}

interface IsobmffMeta {
  top: Box[];
  meta: Box;
  metaChildren: Box[];
  iprp: Box;
  ipco: Box;
  properties: Box[];
  ipmas: { box: Box; parsed: Ipma }[];
  primaryItemId: number | null;
}

function isobmffMeta(bytes: Uint8Array): IsobmffMeta | null {
  const top = boxes(bytes, 0, bytes.length);
  const meta = top?.find((b) => b.type === 'meta');
  if (!top || !meta) return null;
  const metaChildren = childBoxes(bytes, meta, true);
  const iprp = metaChildren?.find((b) => b.type === 'iprp');
  if (!metaChildren || !iprp) return null;
  const iprpChildren = childBoxes(bytes, iprp);
  const ipco = iprpChildren?.find((b) => b.type === 'ipco');
  if (!iprpChildren || !ipco) return null;
  const properties = childBoxes(bytes, ipco);
  if (!properties) return null;
  const ipmas = iprpChildren
    .filter((b) => b.type === 'ipma')
    .flatMap((box) => {
      const parsed = parseIpma(boxPayload(bytes, box));
      return parsed ? [{ box, parsed }] : [];
    });
  const pitm = metaChildren.find((b) => b.type === 'pitm');
  let primaryItemId: number | null = null;
  if (pitm) {
    const payload = boxPayload(bytes, pitm);
    primaryItemId = (payload[0] ?? 0) === 0 ? u16be(payload, 4) : u32be(payload, 4);
  }
  return { top, meta, metaChildren, iprp, ipco, properties, ipmas, primaryItemId };
}

/** Shift file-offset iloc extents past a resized meta box by `delta`. */
function shiftIloc(payload: Uint8Array, metaEnd: number, delta: number): Uint8Array {
  const out = payload.slice();
  const version = out[0] ?? 0;
  const offsetSize = (out[4] ?? 0) >> 4;
  const lengthSize = (out[4] ?? 0) & 15;
  const baseOffsetSize = (out[5] ?? 0) >> 4;
  const indexSize = version === 1 || version === 2 ? (out[5] ?? 0) & 15 : 0;
  const read = (at: number, size: number) => {
    let value = 0;
    for (let i = 0; i < size; i++) value = value * 256 + (out[at + i] ?? 0);
    return value;
  };
  const write = (at: number, size: number, value: number) => {
    if (value >= 256 ** size)
      return refuse('isobmff', 'iloc extent offset overflows its field after embedding');
    for (let i = size - 1; i >= 0; i--) {
      out[at + i] = value & 255;
      value = Math.floor(value / 256);
    }
  };
  let at = 6;
  const itemCount = version < 2 ? u16be(out, at) : u32be(out, at);
  at += version < 2 ? 2 : 4;
  for (let item = 0; item < itemCount; item++) {
    at += version < 2 ? 2 : 4; // item_ID
    const construction = version === 1 || version === 2 ? u16be(out, at) : 0;
    if (version === 1 || version === 2) at += 2;
    at += 2; // data_reference_index
    if (baseOffsetSize > 0) {
      const base = read(at, baseOffsetSize);
      if (construction === 0 && base >= metaEnd) write(at, baseOffsetSize, base + delta);
      at += baseOffsetSize;
    }
    const extentCount = u16be(out, at);
    at += 2;
    for (let extent = 0; extent < extentCount; extent++) {
      at += indexSize;
      if (offsetSize > 0) {
        const offset = read(at, offsetSize);
        if (construction === 0 && offset >= metaEnd) write(at, offsetSize, offset + delta);
        at += offsetSize;
      }
      at += lengthSize;
    }
  }
  return out;
}

function rebuildIsobmff(
  bytes: Uint8Array,
  parsed: IsobmffMeta,
  properties: Uint8Array[],
  ipmas: Uint8Array[],
): Uint8Array {
  const iprpChildren = childBoxes(bytes, parsed.iprp) ?? [];
  const iprpParts: Uint8Array[] = [];
  let ipmaWritten = false;
  for (const child of iprpChildren) {
    if (child.type === 'ipco') iprpParts.push(makeBox('ipco', concat(properties)));
    else if (child.type === 'ipma') {
      if (!ipmaWritten) {
        iprpParts.push(...ipmas);
        ipmaWritten = true;
      }
    } else iprpParts.push(bytes.slice(child.start, child.end));
  }
  if (!ipmaWritten) iprpParts.push(...ipmas);
  const iprp = makeBox('iprp', concat(iprpParts));
  const metaPayload = concat([
    bytes.slice(
      parsed.meta.start + parsed.meta.headerSize,
      parsed.meta.start + parsed.meta.headerSize + 4,
    ),
    ...parsed.metaChildren.map((child) =>
      child.type === 'iprp' ? iprp : bytes.slice(child.start, child.end),
    ),
  ]);
  let meta = makeBox('meta', metaPayload);
  const delta = meta.length - (parsed.meta.end - parsed.meta.start);
  if (delta !== 0 && parsed.metaChildren.some((child) => child.type === 'iloc')) {
    // Item data offsets in iloc are absolute file offsets; extents
    // past the resized meta box move with the boxes that follow it.
    const shifted = concat([
      bytes.slice(
        parsed.meta.start + parsed.meta.headerSize,
        parsed.meta.start + parsed.meta.headerSize + 4,
      ),
      ...parsed.metaChildren.map((child) => {
        if (child.type === 'iprp') return iprp;
        if (child.type === 'iloc')
          return makeBox('iloc', shiftIloc(boxPayload(bytes, child), parsed.meta.end, delta));
        return bytes.slice(child.start, child.end);
      }),
    ]);
    meta = makeBox('meta', shifted);
  }
  return concat(
    parsed.top.map((box) => (box.type === 'meta' ? meta : bytes.slice(box.start, box.end))),
  );
}

const colrKind = (bytes: Uint8Array, box: Box) =>
  box.type === 'colr' ? ascii(bytes, box.start + box.headerSize, 4) : null;

export function extractIsobmffIcc(bytes: Uint8Array): Uint8Array | null {
  const parsed = isobmffMeta(bytes);
  if (!parsed) return null;
  const profileOf = (box: Box) => {
    const kind = colrKind(bytes, box);
    return kind === 'prof' || kind === 'rICC'
      ? bytes.slice(box.start + box.headerSize + 4, box.end)
      : null;
  };
  if (parsed.primaryItemId !== null) {
    for (const { parsed: ipma } of parsed.ipmas) {
      const entry = ipma.entries.find((e) => e.itemId === parsed.primaryItemId);
      for (const assoc of entry?.associations ?? []) {
        const property = parsed.properties[assoc.index - 1];
        const profile = property ? profileOf(property) : null;
        if (profile) return profile;
      }
    }
  }
  for (const property of parsed.properties) {
    const profile = profileOf(property);
    if (profile) return profile;
  }
  return null;
}

export function embedIsobmffIcc(
  format: string,
  bytes: Uint8Array,
  profile: Uint8Array,
): Uint8Array {
  const parsed = isobmffMeta(bytes);
  if (!parsed) return refuse(format, 'no meta/iprp/ipco property box to carry a colr profile');
  if (parsed.primaryItemId === null)
    return refuse(format, 'no pitm primary item to associate the colr profile with');
  const colr = makeBox('colr', concat([new TextEncoder().encode('prof'), profile]));
  const existing = parsed.properties.findIndex((b) => b.type === 'colr');
  const properties: Uint8Array[] = parsed.properties.map((b) => bytes.slice(b.start, b.end));
  let propertyIndex: number;
  if (existing >= 0) {
    properties[existing] = colr;
    propertyIndex = existing + 1;
  } else {
    properties.push(colr);
    propertyIndex = properties.length;
  }
  const ipmas: Ipma[] =
    parsed.ipmas.length > 0
      ? parsed.ipmas.map(({ parsed: ipma }) => structuredClone(ipma))
      : [{ version: 0, flags: 0, entries: [] }];
  let associated = false;
  for (const ipma of ipmas) {
    const entry = ipma.entries.find((e) => e.itemId === parsed.primaryItemId);
    if (entry) {
      if (!entry.associations.some((a) => a.index === propertyIndex))
        entry.associations.push({ index: propertyIndex, essential: false });
      associated = true;
      break;
    }
  }
  if (!associated)
    ipmas[0]!.entries.push({
      itemId: parsed.primaryItemId,
      associations: [{ index: propertyIndex, essential: false }],
    });
  return rebuildIsobmff(bytes, parsed, properties, ipmas.map(encodeIpma));
}

export function stripIsobmffIcc(_format: string, bytes: Uint8Array): Uint8Array {
  const parsed = isobmffMeta(bytes);
  if (!parsed) return bytes;
  const removed = new Set(
    parsed.properties
      .map((b, i) => (colrKind(bytes, b) === 'prof' || colrKind(bytes, b) === 'rICC' ? i + 1 : 0))
      .filter((i) => i > 0),
  );
  if (!removed.size) return bytes;
  const properties: Uint8Array[] = parsed.properties
    .filter((_, i) => !removed.has(i + 1))
    .map((b) => bytes.slice(b.start, b.end));
  const ipmas = parsed.ipmas.map(({ parsed: ipma }) => {
    const copy = structuredClone(ipma);
    for (const entry of copy.entries)
      entry.associations = entry.associations
        .filter((a) => !removed.has(a.index))
        .map((a) => ({
          ...a,
          index: a.index - [...removed].filter((r) => r < a.index).length,
        }));
    return encodeIpma(copy);
  });
  return rebuildIsobmff(bytes, parsed, properties, ipmas);
}

/** AVIF-named aliases for the shared ISOBMFF colr/prof mechanism. */
export const extractAvifIcc = extractIsobmffIcc;
export const embedAvifIcc = (bytes: Uint8Array, profile: Uint8Array) =>
  embedIsobmffIcc('avif', bytes, profile);
export const stripAvifIcc = (bytes: Uint8Array) => stripIsobmffIcc('avif', bytes);
/** HEIC/HEIF-named aliases for the shared ISOBMFF colr/prof mechanism. */
export const extractHeicIcc = extractIsobmffIcc;
export const embedHeicIcc = (bytes: Uint8Array, profile: Uint8Array) =>
  embedIsobmffIcc('heic', bytes, profile);
export const stripHeicIcc = (bytes: Uint8Array) => stripIsobmffIcc('heic', bytes);
