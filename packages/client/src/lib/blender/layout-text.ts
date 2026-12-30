import type { PlacedGlyph, ShapedTextLine, TextLayout } from './evaluate-text';
import { glyphAdvance } from './evaluate-text-glyph-advance';
import type { BlenderText } from './scene-types';
import { textLineWidth } from './text-line-width';

export function layoutText(text: BlenderText, lines: ShapedTextLine[]): TextLayout {
  const lineHeight = text.size * 1.2 * text.lineSpacing;
  const widths = lines.map((line) => textLineWidth(text, line.glyphs));
  const width = Math.max(0, ...widths);
  const height = lines.length > 0 ? (lines.length - 1) * lineHeight + text.size : 0;
  const firstBaseline =
    text.alignY === 'top'
      ? -text.size * 0.8
      : text.alignY === 'middle'
        ? height / 2 - text.size * 0.8
        : text.alignY === 'bottomBaseline'
          ? (lines.length - 1) * lineHeight
          : text.alignY === 'bottom'
            ? height - text.size * 0.8
            : 0;
  const placed: PlacedGlyph[] = [];
  lines.forEach((line, lineIndex) => {
    const lineWidth = widths[lineIndex] as number;
    const target = text.textBoxWidth > 0 ? text.textBoxWidth : width;
    let x =
      text.alignX === 'center'
        ? (target - lineWidth) / 2
        : text.alignX === 'right'
          ? target - lineWidth
          : 0;
    const spaces = line.glyphs.filter((glyph) => glyph.isSpace).length;
    const justifyExtra =
      text.alignX === 'justify' && !line.paragraphEnd && spaces > 0
        ? Math.max(0, target - lineWidth) / spaces
        : 0;
    const y = firstBaseline - lineIndex * lineHeight;
    for (const glyph of line.glyphs) {
      placed.push({ glyph, x, y });
      x += glyphAdvance(text, glyph) + (glyph.isSpace ? justifyExtra : 0);
    }
  });
  return { placed, lines: lines.length, width, height };
}
