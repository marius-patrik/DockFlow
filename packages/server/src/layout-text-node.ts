import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { leadingOf } from '@dockflow/plugin-vector/functions/illustrator/leading-of';
import { listPrefix } from '@dockflow/plugin-vector/functions/illustrator/list-prefix';
import type {
  CharacterAttrs,
  Subpath,
  TextNode,
  VectorDocument,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { placeGlyphsOnPath } from '@dockflow/plugin-vector/functions/illustrator/place-glyphs-on-path';
import { resolveTextAttrs } from '@dockflow/plugin-vector/functions/illustrator/resolve-text-attrs';
import { wrapText } from '@dockflow/plugin-vector/functions/illustrator/wrap-text';
import type { TextLayout } from './illustrator-text';
import { shapeRun } from './shape-run';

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
