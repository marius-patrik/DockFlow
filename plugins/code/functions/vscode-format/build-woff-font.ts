import type { GlyphPoint } from '@dockflow/plugin-code/functions/vscode-format/svg-glyph-contours';

/**
 * Glyph contours → WOFF font (PLAN 29, decision D2), no
 * dependency: a minimal TrueType sfnt (OS/2, cmap format 4, glyf,
 * head, hhea, hmtx, loca, maxp, name, post) wrapped in WOFF with
 * tables stored uncompressed (valid WOFF; icon fonts are tiny).
 * Deterministic: same glyphs in, same bytes out. Glyph 0 is the
 * empty .notdef; caller glyphs map from their codepoints.
 * Contract: .agents/requirements/vscode-format-extended.md §2
 */
export interface WoffGlyph {
  codepoint: number;
  contours: GlyphPoint[][];
  advanceWidth: number;
}

class Writer {
  bytes: number[] = [];
  u8(value: number) {
    this.bytes.push(value & 0xff);
  }
  u16(value: number) {
    this.bytes.push((value >> 8) & 0xff, value & 0xff);
  }
  i16(value: number) {
    this.u16(value & 0xffff);
  }
  u32(value: number) {
    this.bytes.push(
      (value >>> 24) & 0xff,
      (value >>> 16) & 0xff,
      (value >>> 8) & 0xff,
      value & 0xff,
    );
  }
  tag(text: string) {
    for (const char of text) this.u8(char.charCodeAt(0));
  }
  pad4() {
    while (this.bytes.length % 4 !== 0) this.u8(0);
  }
  toBytes(): Uint8Array {
    return new Uint8Array(this.bytes);
  }
}

function checksum(data: Uint8Array): number {
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) {
    const word =
      ((data[i] ?? 0) << 24) |
      ((data[i + 1] ?? 0) << 16) |
      ((data[i + 2] ?? 0) << 8) |
      (data[i + 3] ?? 0);
    sum = (sum + word) >>> 0;
  }
  return sum >>> 0;
}

interface PlacedGlyph {
  codepoint: number;
  contours: { x: number; y: number }[][];
  advanceWidth: number;
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
}

function place(glyph: WoffGlyph): PlacedGlyph {
  const contours = glyph.contours.map((contour) =>
    contour.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })),
  );
  const points = contours.flat();
  return {
    codepoint: glyph.codepoint,
    contours,
    advanceWidth: Math.max(1, Math.round(glyph.advanceWidth)),
    xMin: points.length ? Math.min(...points.map((p) => p.x)) : 0,
    yMin: points.length ? Math.min(...points.map((p) => p.y)) : 0,
    xMax: points.length ? Math.max(...points.map((p) => p.x)) : 0,
    yMax: points.length ? Math.max(...points.map((p) => p.y)) : 0,
  };
}

function glyfTable(glyphs: PlacedGlyph[]): { data: Uint8Array; offsets: number[] } {
  const writer = new Writer();
  const offsets: number[] = [];
  for (const glyph of glyphs) {
    offsets.push(writer.bytes.length);
    if (glyph.contours.length === 0) continue;
    writer.i16(glyph.contours.length);
    writer.i16(glyph.xMin);
    writer.i16(glyph.yMin);
    writer.i16(glyph.xMax);
    writer.i16(glyph.yMax);
    let end = -1;
    for (const contour of glyph.contours) {
      end += contour.length;
      writer.u16(end);
    }
    writer.u16(0); // instructionLength
    const points = glyph.contours.flat();
    for (const _point of points) writer.u8(1); // on-curve, int16 deltas
    let prevX = 0;
    for (const point of points) {
      writer.i16(point.x - prevX);
      prevX = point.x;
    }
    let prevY = 0;
    for (const point of points) {
      writer.i16(point.y - prevY);
      prevY = point.y;
    }
    writer.pad4();
  }
  offsets.push(writer.bytes.length);
  return { data: writer.toBytes(), offsets };
}

function cmapTable(glyphs: PlacedGlyph[]): Uint8Array {
  // One segment per glyph (idDelta addressing) + terminator.
  const segments = glyphs
    .map((glyph, glyphId) => ({ codepoint: glyph.codepoint, glyphId }))
    .filter((entry) => entry.codepoint > 0)
    .sort((a, b) => a.codepoint - b.codepoint);
  const segCount = segments.length + 1;
  const pow2 = 2 ** Math.floor(Math.log2(segCount));
  const writer = new Writer();
  writer.u16(0); // version
  writer.u16(1); // numTables
  writer.u16(3); // platformID Windows
  writer.u16(1); // encodingID Unicode BMP
  writer.u32(12); // offset
  writer.u16(4); // format
  writer.u16(16 + 8 * segCount); // length
  writer.u16(0); // language
  writer.u16(segCount * 2);
  writer.u16(pow2 * 2); // searchRange
  writer.u16(Math.log2(pow2)); // entrySelector
  writer.u16(segCount * 2 - pow2 * 2); // rangeShift
  for (const segment of segments) writer.u16(segment.codepoint);
  writer.u16(0xffff);
  writer.u16(0); // reservedPad
  for (const segment of segments) writer.u16(segment.codepoint);
  writer.u16(0xffff);
  for (const segment of segments) writer.i16(segment.glyphId - segment.codepoint);
  writer.i16(1); // terminator delta maps 0xFFFF -> glyph 0
  for (let i = 0; i < segCount; i++) writer.u16(0); // idRangeOffsets
  return writer.toBytes();
}

function nameTable(family: string): Uint8Array {
  const postScript = family.replace(/[^A-Za-z0-9-]/g, '') || 'DockflowIcons';
  const records: [number, string][] = [
    [1, family],
    [2, 'Regular'],
    [4, `${family} Regular`],
    [6, postScript],
  ];
  const writer = new Writer();
  writer.u16(0);
  writer.u16(records.length);
  writer.u16(6 + records.length * 12);
  let offset = 0;
  const strings: Uint8Array[] = [];
  for (const [nameId, text] of records) {
    const encoded = new Uint8Array(text.length * 2);
    for (let i = 0; i < text.length; i++) {
      encoded[i * 2] = text.charCodeAt(i) >> 8;
      encoded[i * 2 + 1] = text.charCodeAt(i) & 0xff;
    }
    writer.u16(3);
    writer.u16(1);
    writer.u16(0x409);
    writer.u16(nameId);
    writer.u16(encoded.length);
    writer.u16(offset);
    offset += encoded.length;
    strings.push(encoded);
  }
  for (const encoded of strings) for (const byte of encoded) writer.u8(byte);
  return writer.toBytes();
}

export function buildWoffFont(input: { family: string; glyphs: WoffGlyph[] }): Uint8Array {
  const glyphs: PlacedGlyph[] = [
    place({ codepoint: 0, contours: [], advanceWidth: 1000 }),
    ...input.glyphs.map(place),
  ];
  const numGlyphs = glyphs.length;
  const xMin = Math.min(...glyphs.map((g) => g.xMin));
  const yMin = Math.min(...glyphs.map((g) => g.yMin));
  const xMax = Math.max(...glyphs.map((g) => g.xMax));
  const yMax = Math.max(...glyphs.map((g) => g.yMax));
  const advanceMax = Math.max(...glyphs.map((g) => g.advanceWidth));
  const codepoints = glyphs.map((g) => g.codepoint).filter((c) => c > 0);
  const firstChar = codepoints.length ? Math.min(...codepoints) : 0xe000;
  const lastChar = codepoints.length ? Math.max(...codepoints) : 0xe000;

  const glyf = glyfTable(glyphs);
  const longLoca = glyf.data.length > 0x1fffe;
  const loca = new Writer();
  for (const offset of glyf.offsets) {
    if (longLoca) loca.u32(offset);
    else loca.u16(offset / 2);
  }

  const head = new Writer();
  head.u32(0x00010000);
  head.u32(0x00010000); // fontRevision
  head.u32(0); // checkSumAdjustment, patched below
  head.u32(0x5f0f3cf5); // magicNumber
  head.u16(0); // flags
  head.u16(1000); // unitsPerEm
  head.u32(0);
  head.u32(2082844800); // created (1970, Mac epoch) — deterministic
  head.u32(0);
  head.u32(2082844800); // modified
  head.i16(xMin);
  head.i16(yMin);
  head.i16(xMax);
  head.i16(yMax);
  head.u16(0); // macStyle
  head.u16(8); // lowestRecPPEM
  head.i16(2); // fontDirectionHint
  head.i16(longLoca ? 1 : 0); // indexToLocFormat
  head.i16(0); // glyphDataFormat

  const hhea = new Writer();
  hhea.u32(0x00010000);
  hhea.i16(1000); // ascender
  hhea.i16(0); // descender
  hhea.i16(0); // lineGap
  hhea.u16(advanceMax);
  hhea.i16(xMin); // minLeftSideBearing
  hhea.i16(0); // minRightSideBearing
  hhea.i16(xMax); // xMaxExtent
  hhea.i16(1); // caretSlopeRise
  hhea.i16(0); // caretSlopeRun
  hhea.i16(0); // caretOffset
  hhea.i16(0);
  hhea.i16(0);
  hhea.i16(0);
  hhea.i16(0); // reserved
  hhea.i16(0); // metricDataFormat
  hhea.u16(numGlyphs); // numberOfHMetrics

  const hmtx = new Writer();
  for (const glyph of glyphs) {
    hmtx.u16(glyph.advanceWidth);
    hmtx.i16(glyph.xMin);
  }

  const maxp = new Writer();
  maxp.u32(0x00010000);
  maxp.u16(numGlyphs);
  maxp.u16(Math.max(0, ...glyphs.map((g) => g.contours.flat().length))); // maxPoints
  maxp.u16(Math.max(0, ...glyphs.map((g) => g.contours.length))); // maxContours
  maxp.u16(0); // maxCompositePoints
  maxp.u16(0); // maxCompositeContours
  maxp.u16(2); // maxZones
  maxp.u16(0); // maxTwilightPoints
  maxp.u16(0); // maxStorage
  maxp.u16(0); // maxFunctionDefs
  maxp.u16(0); // maxInstructionDefs
  maxp.u16(0); // maxStackElements
  maxp.u16(0); // maxSizeOfInstructions
  maxp.u16(0); // maxComponentElements
  maxp.u16(0); // maxComponentDepth

  const os2 = new Writer();
  os2.u16(4); // version
  os2.i16(advanceMax); // xAvgCharWidth
  os2.u16(400); // usWeightClass
  os2.u16(5); // usWidthClass
  os2.u16(0); // fsType
  os2.i16(650);
  os2.i16(600);
  os2.i16(0);
  os2.i16(75); // subscript
  os2.i16(650);
  os2.i16(600);
  os2.i16(0);
  os2.i16(350); // superscript
  os2.i16(50);
  os2.i16(300); // strikeout
  os2.i16(0); // sFamilyClass
  for (let i = 0; i < 10; i++) os2.u8(0); // panose
  os2.u32(0); // ulUnicodeRange1
  os2.u32(1 << 25); // ulUnicodeRange2: Private Use Area
  os2.u32(0);
  os2.u32(0);
  os2.tag('DFLW'); // achVendID
  os2.u16(0x40); // fsSelection regular
  os2.u16(firstChar);
  os2.u16(lastChar);
  os2.i16(1000); // sTypoAscender
  os2.i16(0); // sTypoDescender
  os2.i16(0); // sTypoLineGap
  os2.u16(1000); // usWinAscent
  os2.u16(0); // usWinDescent
  os2.u32(0); // ulCodePageRange1
  os2.u32(0); // ulCodePageRange2
  os2.i16(500); // sxHeight
  os2.i16(700); // sCapHeight
  os2.u16(0); // usDefaultChar
  os2.u16(32); // usBreakChar
  os2.u16(0); // usMaxContext

  const post = new Writer();
  post.u32(0x00030000); // format 3, no glyph names
  post.u32(0); // italicAngle
  post.i16(-100); // underlinePosition
  post.i16(50); // underlineThickness
  post.u32(0); // isFixedPitch
  post.u32(0);
  post.u32(0);
  post.u32(0);
  post.u32(0);

  const tables: [string, Uint8Array][] = [
    ['OS/2', os2.toBytes()],
    ['cmap', cmapTable(glyphs)],
    ['glyf', glyf.data],
    ['head', head.toBytes()],
    ['hhea', hhea.toBytes()],
    ['hmtx', hmtx.toBytes()],
    ['loca', loca.toBytes()],
    ['maxp', maxp.toBytes()],
    ['name', nameTable(input.family)],
    ['post', post.toBytes()],
  ];
  tables.sort((a, b) => (a[0] < b[0] ? -1 : 1));

  // sfnt layout first, so checkSumAdjustment is over the real font.
  const numTables = tables.length;
  const pow2 = 2 ** Math.floor(Math.log2(numTables));
  const sfntHeaderSize = 12 + numTables * 16;
  let offset = sfntHeaderSize;
  const placed = tables.map(([tag, data]) => {
    const entry = { tag, data, offset, checksum: checksum(data) };
    offset += Math.ceil(data.length / 4) * 4;
    return entry;
  });
  const sfnt = new Writer();
  sfnt.u32(0x00010000);
  sfnt.u16(numTables);
  sfnt.u16(pow2 * 16); // searchRange
  sfnt.u16(Math.log2(pow2)); // entrySelector
  sfnt.u16(numTables * 16 - pow2 * 16); // rangeShift
  for (const entry of placed) {
    sfnt.tag(entry.tag);
    sfnt.u32(entry.checksum);
    sfnt.u32(entry.offset);
    sfnt.u32(entry.data.length);
  }
  for (const entry of placed) {
    while (sfnt.bytes.length < entry.offset) sfnt.u8(0);
    for (const byte of entry.data) sfnt.u8(byte);
    sfnt.pad4();
  }
  const sfntBytes = sfnt.toBytes();
  const adjustment = (0xb1b0afba - checksum(sfntBytes)) >>> 0;
  const headEntry = placed.find((entry) => entry.tag === 'head');
  if (headEntry) {
    const at = headEntry.offset + 8;
    sfntBytes[at] = adjustment >>> 24;
    sfntBytes[at + 1] = (adjustment >>> 16) & 0xff;
    sfntBytes[at + 2] = (adjustment >>> 8) & 0xff;
    sfntBytes[at + 3] = adjustment & 0xff;
    headEntry.data = sfntBytes.subarray(headEntry.offset, headEntry.offset + headEntry.data.length);
    headEntry.checksum = checksum(headEntry.data);
  }

  // WOFF wrap: header + directory + tables stored uncompressed.
  const woffHeaderSize = 44 + numTables * 20;
  let woffOffset = woffHeaderSize;
  const woffPlaced = placed.map((entry) => {
    const placedEntry = { ...entry, woffOffset };
    woffOffset += Math.ceil(entry.data.length / 4) * 4;
    return placedEntry;
  });
  const woff = new Writer();
  woff.tag('wOFF');
  woff.u32(0x00010000); // flavor: TrueType
  woff.u32(woffOffset); // total length
  woff.u16(numTables);
  woff.u16(0); // reserved
  woff.u32(sfntBytes.length); // totalSfntSize
  woff.u16(1); // majorVersion
  woff.u16(0); // minorVersion
  woff.u32(0); // metaOffset
  woff.u32(0); // metaLength
  woff.u32(0); // metaOrigLength
  woff.u32(0); // privOffset
  woff.u32(0); // privLength
  for (const entry of woffPlaced) {
    woff.tag(entry.tag);
    woff.u32(entry.woffOffset);
    woff.u32(entry.data.length); // compLength = origLength (stored)
    woff.u32(entry.data.length);
    woff.u32(entry.checksum);
  }
  for (const entry of woffPlaced) {
    while (woff.bytes.length < entry.woffOffset) woff.u8(0);
    for (const byte of entry.data) woff.u8(byte);
    woff.pad4();
  }
  return woff.toBytes();
}
