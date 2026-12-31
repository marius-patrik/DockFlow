import type { ShapedTextGlyph, ShapedTextLine } from './evaluate-text';
import { glyphAdvance } from './evaluate-text-glyph-advance';
import type { BlenderText } from './scene-types';

/** Greedy wrap of one shaped paragraph at space glyphs to the text
 * box width (world units). Lines keep their glyphs; the breaking
 * space is dropped and leading spaces of continuation lines too. */
export function wrapGlyphParagraph(text: BlenderText, glyphs: ShapedTextGlyph[]): ShapedTextLine[] {
  if (text.textBoxWidth <= 0) return [{ glyphs, paragraphEnd: true }];
  const lines: ShapedTextGlyph[][] = [];
  let line: ShapedTextGlyph[] = [];
  let width = 0;
  let lastBreak = -1;
  let widthAtBreak = 0;
  const pushLine = (upto: number) => {
    lines.push(line.slice(0, upto));
  };
  for (const glyph of glyphs) {
    const advance = glyphAdvance(text, glyph);
    if (line.length === 0 && glyph.isSpace) continue;
    if (width + advance > text.textBoxWidth && line.length > 0) {
      if (glyph.isSpace) {
        pushLine(line.length);
        line = [];
        width = 0;
        lastBreak = -1;
        continue;
      }
      if (lastBreak >= 0) {
        pushLine(lastBreak);
        line = line.slice(lastBreak + 1);
        width -= widthAtBreak;
        // Recompute break bookkeeping for the carried-over tail.
        lastBreak = -1;
        let tail = 0;
        line.forEach((carried, i) => {
          if (carried.isSpace) {
            lastBreak = i;
            widthAtBreak = tail + glyphAdvance(text, carried);
          }
          tail += glyphAdvance(text, carried);
        });
        width = tail;
      } else {
        pushLine(line.length);
        line = [];
        width = 0;
      }
      if (line.length === 0 && glyph.isSpace) continue;
    }
    if (glyph.isSpace) {
      lastBreak = line.length;
      widthAtBreak = width + advance;
    }
    line.push(glyph);
    width += advance;
  }
  lines.push(line);
  return lines.map((lineGlyphs, i) => ({
    glyphs: lineGlyphs,
    paragraphEnd: i === lines.length - 1,
  }));
}
