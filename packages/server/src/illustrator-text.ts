/**
 * Server type engine (Vector slice 4): font registry over system fonts,
 * HarfBuzz shaping with OpenType features + variable-font axes, and the
 * paragraph layout engine (wrap/justify/align/indents/lists/hyphenation/
 * overflow) producing glyph outline subpaths in em units relative to the
 * text node origin. Client renders; all processing stays server-side.
 */
import { existsSync, readFileSync } from 'node:fs';
import { leadingOf } from '@dockflow/client/lib/illustrator/leading-of';
import { listPrefix } from '@dockflow/client/lib/illustrator/list-prefix';
import type {
  CharacterAttrs,
  ParagraphAttrs,
  Subpath,
  TextNode,
  VectorDocument,
} from '@dockflow/client/lib/illustrator/model';
import { placeGlyphsOnPath } from '@dockflow/client/lib/illustrator/place-glyphs-on-path';
import { resolveTextAttrs } from '@dockflow/client/lib/illustrator/resolve-text-attrs';
import { parsePathData } from '@dockflow/client/lib/illustrator/svg';
import type { ShapedGlyph } from '@dockflow/client/lib/illustrator/text';
import { wrapText } from '@dockflow/client/lib/illustrator/wrap-text';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { TRPCError } from '@trpc/server';

export interface FontFamily {
  family: string;
  styles: { style: string; path: string }[];
}
const FONT_DIRS: [string, string[]][] = [
  [
    'Noto Sans',
    [
      'noto/NotoSans-Regular.ttf',
      'noto/NotoSans-Bold.ttf',
      'noto/NotoSans-Italic.ttf',
      'noto/NotoSans-BoldItalic.ttf',
    ],
  ],
  [
    'Noto Serif',
    ['noto/NotoSerif-Regular.ttf', 'noto/NotoSerif-Bold.ttf', 'noto/NotoSerif-Italic.ttf'],
  ],
  ['DejaVu Sans', ['dejavu/DejaVuSans.ttf', 'dejavu/DejaVuSans-Bold.ttf']],
  ['DejaVu Serif', ['dejavu/DejaVuSerif.ttf', 'dejavu/DejaVuSerif-Bold.ttf']],
  ['DejaVu Sans Mono', ['dejavu/DejaVuSansMono.ttf', 'dejavu/DejaVuSansMono-Bold.ttf']],
  [
    'Liberation Sans',
    [
      'liberation/LiberationSans-Regular.ttf',
      'liberation/LiberationSans-Bold.ttf',
      'liberation/LiberationSans-Italic.ttf',
    ],
  ],
  [
    'Liberation Serif',
    ['liberation/LiberationSerif-Regular.ttf', 'liberation/LiberationSerif-Bold.ttf'],
  ],
  [
    'Liberation Mono',
    ['liberation/LiberationMono-Regular.ttf', 'liberation/LiberationMono-Bold.ttf'],
  ],
  ['FreeSans', ['freefont/FreeSans.ttf', 'freefont/FreeSansBold.ttf']],
  ['FreeSerif', ['freefont/FreeSerif.ttf', 'freefont/FreeSerifBold.ttf']],
];
const styleOf = (path: string) =>
  /BoldItalic|BoldOblique/.test(path)
    ? 'Bold Italic'
    : /Bold/.test(path)
      ? 'Bold'
      : /Italic|Oblique/.test(path)
        ? 'Italic'
        : 'Regular';
export function listFonts(): FontFamily[] {
  const families: FontFamily[] = [];
  if (process.env.ILLUSTRATOR_FONT && existsSync(process.env.ILLUSTRATOR_FONT)) {
    families.push({
      family: 'Custom',
      styles: [{ style: 'Regular', path: process.env.ILLUSTRATOR_FONT }],
    });
  }
  for (const [family, files] of FONT_DIRS) {
    const styles = files
      .map((f) => `/usr/share/fonts/truetype/${f}`)
      .filter((p) => existsSync(p))
      .map((path) => ({ style: styleOf(path), path }));
    if (styles.length) families.push({ family, styles });
  }
  return families;
}
function fontPath(family: string, bold = false, italic = false): string {
  const families = listFonts();
  const found =
    families.find((f) => f.family.toLowerCase() === family.toLowerCase()) ?? families[0];
  if (!found)
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'No server font available for shaping',
    });
  const want = bold && italic ? 'Bold Italic' : bold ? 'Bold' : italic ? 'Italic' : 'Regular';
  const style = found.styles.find((s) => s.style === want) ?? found.styles[0];
  if (!style)
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'No server font available for shaping',
    });
  return style.path;
}

type Hb = typeof import('harfbuzzjs');
let hbPromise: Promise<Hb> | null = null;
const loadHb = () => (hbPromise ??= import('harfbuzzjs'));
interface LoadedFont {
  hb: Hb;
  face: InstanceType<Hb['Face']>;
  font: InstanceType<Hb['Font']>;
  upem: number;
}
async function loadFont(
  family: string,
  variations: Record<string, number>,
  bold = false,
  italic = false,
): Promise<LoadedFont> {
  const hb = await loadHb();
  const data = readFileSync(fontPath(family, bold, italic));
  const blob = new hb.Blob(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
  const face = new hb.Face(blob, 0);
  const font = new hb.Font(face);
  const axes = Object.entries(variations);
  if (axes.length) font.setVariations(axes.map(([tag, value]) => new hb.Variation(tag, value)));
  return { hb, face, font, upem: face.upem || 1000 };
}

/** Shape one run; glyphs in em units (y-up), tracking applied to advances. */
export async function shapeRun(
  text: string,
  character: CharacterAttrs,
  paragraph?: ParagraphAttrs,
  style?: { bold?: boolean; italic?: boolean },
): Promise<{ glyphs: ShapedGlyph[]; advance: number }> {
  const { hb, font, upem } = await loadFont(
    character.fontFamily,
    character.variations,
    style?.bold,
    style?.italic,
  );
  const shaped =
    character.caps === 'all' || character.caps === 'small' ? text.toLocaleUpperCase() : text;
  const buffer = new hb.Buffer();
  buffer.addText(shaped);
  buffer.guessSegmentProperties();
  if (paragraph?.language) buffer.setLanguage(paragraph.language);
  const features = Object.entries(character.features).map(
    ([tag, value]) => new hb.Feature(tag, value ? 1 : 0),
  );
  if (character.kerning === 'manual') features.push(new hb.Feature('kern', 0));
  hb.shape(font, buffer, features);
  const infos = buffer.getGlyphInfos();
  const positions = buffer.getGlyphPositions();
  const glyphs: ShapedGlyph[] = [];
  let cursor = 0;
  infos.forEach((info, i) => {
    const pos = positions[i]!;
    const pathData = font.glyphToPath(info.codepoint);
    const subpaths: Subpath[] = pathData
      ? parsePathData(pathData).map((sp) => ({
          closed: sp.closed,
          anchors: sp.anchors.map((a) => ({
            point: { x: (pos.xOffset + a.point.x) / upem, y: (pos.yOffset + a.point.y) / upem },
            inHandle: a.inHandle
              ? { x: (pos.xOffset + a.inHandle.x) / upem, y: (pos.yOffset + a.inHandle.y) / upem }
              : undefined,
            outHandle: a.outHandle
              ? { x: (pos.xOffset + a.outHandle.x) / upem, y: (pos.yOffset + a.outHandle.y) / upem }
              : undefined,
          })),
        }))
      : [];
    const advance = pos.xAdvance / upem + character.tracking / 1000;
    glyphs.push({ subpaths, advance, cluster: info.cluster });
    cursor += advance;
  });
  return { glyphs, advance: cursor };
}

/** Back-compat single-line shaping (slice 1 shapeText procedure). */
export async function shapeTextSimple(
  text: string,
  character: CharacterAttrs,
): Promise<{ subpaths: Subpath[]; advance: number }> {
  const { glyphs, advance } = await shapeRun(text, character);
  const subpaths: Subpath[] = [];
  let x = 0;
  for (const glyph of glyphs) {
    for (const sp of glyph.subpaths) subpaths.push(translateEm(sp, x, 0));
    x += glyph.advance;
  }
  return { subpaths, advance };
}
const translateEm = (sp: Subpath, dx: number, dy: number): Subpath => ({
  closed: sp.closed,
  anchors: sp.anchors.map((a) => ({
    point: { x: a.point.x + dx, y: a.point.y + dy },
    inHandle: a.inHandle ? { x: a.inHandle.x + dx, y: a.inHandle.y + dy } : undefined,
    outHandle: a.outHandle ? { x: a.outHandle.x + dx, y: a.outHandle.y + dy } : undefined,
    smooth: a.smooth,
  })),
});
/** Transform glyph outlines by character attrs (scale/rotation/baseline/caps). */
function transformGlyph(
  sp: Subpath,
  c: CharacterAttrs,
  originX: number,
  baselineY: number,
): Subpath {
  const posScale = c.position === 'normal' ? 1 : 0.583;
  const posShift = c.position === 'superscript' ? 0.35 : c.position === 'subscript' ? -0.15 : 0;
  const smallCaps = c.caps === 'small' ? 0.8 : 1;
  const sx = (c.horizontalScale / 100) * posScale * smallCaps;
  const sy = (c.verticalScale / 100) * posScale * smallCaps;
  const rad = (c.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const map = (p: { x: number; y: number }) => {
    const gx = p.x * sx;
    const gy = p.y * sy;
    return {
      x: originX + gx * cos - gy * sin,
      y: baselineY + posShift + c.baselineShift / c.fontSize + gx * sin + gy * cos,
    };
  };
  return {
    closed: sp.closed,
    anchors: sp.anchors.map((a) => ({
      point: map(a.point),
      inHandle: a.inHandle ? map(a.inHandle) : undefined,
      outHandle: a.outHandle ? map(a.outHandle) : undefined,
      smooth: a.smooth,
    })),
  };
}
const ruleSubpath = (x: number, y: number, width: number, thickness: number): Subpath => ({
  closed: true,
  anchors: [
    { point: { x, y } },
    { point: { x: x + width, y } },
    { point: { x: x + width, y: y - thickness } },
    { point: { x, y: y - thickness } },
  ],
});

export interface TextLayout {
  glyphSubpaths: Subpath[];
  lines: { text: string; width: number }[];
  overflowText: string;
  width: number; // points
  height: number; // points
}
/**
 * Full layout for a text node. Point type: one line per paragraph, aligned
 * around the origin. Area type: wrapped in width×height (origin = frame
 * top-left, first baseline one leading down), overflow reported. Path type:
 * glyphs placed along pathSubpaths. Vertical: glyphs stacked top-down.
 */
export async function layoutTextNode(doc: VectorDocument, node: TextNode): Promise<TextLayout> {
  const { character, paragraph } = resolveTextAttrs(doc, node);
  const size = character.fontSize;
  const leading = leadingOf(character);
  const mode = node.mode ?? 'point';
  const measureCache = new Map<string, number>();
  const measure = async (text: string) => {
    if (!measureCache.has(text)) {
      measureCache.set(text, (await shapeRun(text, character, paragraph)).advance * size);
    }
    return measureCache.get(text) as number;
  };
  // Synchronous measure for wrap: pre-measure words/paragraphs first.
  const words = new Set<string>();
  for (const para of node.text.split('\n')) for (const w of para.split(/\s+/)) if (w) words.add(w);
  for (const w of words) await measure(w);
  await measure(' ');
  const syncMeasure = (text: string) => {
    if (measureCache.has(text)) return measureCache.get(text) as number;
    // sum of word measures + spaces (kerning across spaces is negligible)
    return text
      .split(' ')
      .reduce(
        (sum, w, i) =>
          sum +
          (measureCache.get(w) ?? w.length * size * 0.5) +
          (i ? (measureCache.get(' ') ?? size * 0.25) : 0),
        0,
      );
  };

  if (mode === 'path' && node.pathSubpaths?.length) {
    const { glyphs } = await shapeRun(node.text.replace(/\n/g, ' '), character, paragraph);
    const placed = placeGlyphsOnPath(
      glyphs,
      node.pathSubpaths,
      omitUndefined({
        origin: { x: node.x, y: node.y },
        fontSize: size,
        effect: node.pathEffect,
        flip: node.pathFlip,
        startOffset: node.pathStartOffset,
        align: (paragraph.align === 'center'
          ? 'center'
          : paragraph.align === 'right'
            ? 'right'
            : 'left') as 'center' | 'right' | 'left',
      }),
    );
    return {
      glyphSubpaths: placed.subpaths,
      lines: [{ text: node.text, width: glyphs.reduce((s, g) => s + g.advance, 0) * size }],
      overflowText: placed.overflow ? node.text.slice(-placed.overflow) : '',
      width: 0,
      height: 0,
    };
  }
  if (mode === 'vertical') {
    const { glyphs } = await shapeRun(node.text.replace(/\n/g, ''), character, paragraph);
    const subpaths: Subpath[] = [];
    glyphs.forEach((glyph, i) => {
      for (const sp of glyph.subpaths) {
        subpaths.push(transformGlyph(sp, character, -glyph.advance / 2, -(i * leading) / size));
      }
    });
    return {
      glyphSubpaths: subpaths,
      lines: [{ text: node.text, width: size }],
      overflowText: '',
      width: size,
      height: glyphs.length * leading,
    };
  }

  const frameWidth = mode === 'area' ? (node.width ?? 300) : Number.POSITIVE_INFINITY;
  const indentFor = (first: boolean) =>
    paragraph.leftIndent + paragraph.rightIndent + (first ? paragraph.firstLineIndent : 0);
  const { lines, overflow } = wrapText(
    node.text,
    syncMeasure,
    (_p, first) => Math.max(10, frameWidth - indentFor(first)),
    omitUndefined({
      hyphenate: paragraph.hyphenate,
      language: paragraph.language,
      maxLines:
        mode === 'area' && node.height ? Math.max(1, Math.floor(node.height / leading)) : undefined,
    }),
  );
  const subpaths: Subpath[] = [];
  let yPts = mode === 'area' ? leading : 0; // baseline, points below origin
  let maxWidth = 0;
  let lastParagraph = -1;
  for (const line of lines) {
    if (line.paragraphIndex !== lastParagraph) {
      if (lastParagraph >= 0) yPts += paragraph.spaceAfter + paragraph.spaceBefore;
      lastParagraph = line.paragraphIndex;
    }
    const prefix = line.firstOfParagraph ? listPrefix(paragraph.list, line.paragraphIndex) : '';
    const display = prefix ? `${prefix.replace('\t', ' ')}${line.text}` : line.text;
    const { glyphs, advance } = await shapeRun(display, character, paragraph);
    const lineWidth = advance * size;
    maxWidth = Math.max(maxWidth, lineWidth);
    const available = (mode === 'area' ? frameWidth : lineWidth) - indentFor(line.firstOfParagraph);
    const justify =
      paragraph.align.startsWith('justify') &&
      !(line.lastOfParagraph && paragraph.align !== 'justify-all') &&
      mode === 'area';
    const gaps = Math.max(0, display.split(' ').length - 1);
    const extraPerGap = justify && gaps > 0 ? Math.max(0, available - lineWidth) / gaps : 0;
    let startX =
      mode === 'area'
        ? paragraph.leftIndent + (line.firstOfParagraph ? paragraph.firstLineIndent : 0)
        : 0;
    if (paragraph.align === 'center' || paragraph.align === 'justify-last-center')
      startX += (available - lineWidth) / 2;
    if (paragraph.align === 'right' || paragraph.align === 'justify-last-right')
      startX += available - lineWidth;
    if (paragraph.hangingPunctuation && /^["“‘'([]/.test(display)) startX -= size * 0.3;
    let cursorEm = startX / size;
    const baselineEm = -yPts / size;
    for (const glyph of glyphs) {
      for (const sp of glyph.subpaths)
        subpaths.push(transformGlyph(sp, character, cursorEm, baselineEm));
      cursorEm += glyph.advance;
      // justification: widen space glyphs (cluster points at a space char)
      if (extraPerGap && display[glyph.cluster] === ' ') cursorEm += extraPerGap / size;
    }
    const ruleWidth = (cursorEm * size - startX) / size;
    if (character.underline)
      subpaths.push(ruleSubpath(startX / size, baselineEm - 0.12, ruleWidth, 0.05));
    if (character.strikethrough)
      subpaths.push(ruleSubpath(startX / size, baselineEm + 0.28, ruleWidth, 0.05));
    yPts += leading;
  }
  return {
    glyphSubpaths: subpaths,
    lines: lines.map((l) => ({ text: l.text, width: l.width })),
    overflowText: overflow,
    width: mode === 'area' ? frameWidth : maxWidth,
    height: yPts,
  };
}

/** Glyph browser data: supported codepoints, searchable, paged. */
export async function listGlyphs(
  family: string,
  query: string,
  offset: number,
  limit: number,
): Promise<{
  glyphs: { char: string; codepoint: number; name: string }[];
  total: number;
  features: string[];
  axes: Record<string, unknown>;
}> {
  const { face } = await loadFont(family, {});
  const all = [...face.collectUnicodes()].filter((cp) => cp >= 0x20 && cp !== 0x7f);
  const q = query.trim().toLowerCase();
  const filtered = q
    ? all.filter((cp) => {
        const char = String.fromCodePoint(cp);
        return char.toLowerCase().includes(q) || cp.toString(16).includes(q.replace(/^u\+/, ''));
      })
    : all;
  return {
    glyphs: filtered.slice(offset, offset + limit).map((cp) => ({
      char: String.fromCodePoint(cp),
      codepoint: cp,
      name: `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`,
    })),
    total: filtered.length,
    features: [
      ...new Set([...face.getTableFeatureTags('GSUB'), ...face.getTableFeatureTags('GPOS')]),
    ].sort(),
    axes: face.getAxisInfos() as Record<string, unknown>,
  };
}
