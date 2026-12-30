import type { ShapedTextGlyph, ShapedTextLine } from '@dockflow/client/lib/blender/evaluate-text';
import type { BlenderText } from '@dockflow/client/lib/blender/scene-types';
import { wrapGlyphParagraph } from '@dockflow/client/lib/blender/wrap-glyph-paragraph';
import { UNIT_FONT_SIZE } from './blender-text';
import { shapeRun } from './illustrator-text';

export async function shapeTextLines(text: BlenderText): Promise<ShapedTextLine[]> {
  const character = {
    fontFamily: text.fontFamily,
    fontSize: UNIT_FONT_SIZE,
    leading: 0,
    tracking: 0,
    baselineShift: 0,
    horizontalScale: 100,
    verticalScale: 100,
    rotation: 0,
    caps: 'none' as const,
    position: 'normal' as const,
    underline: false,
    strikethrough: false,
    kerning: 'metrics' as const,
    features: {},
    variations: {},
  };
  const lines: ShapedTextLine[] = [];
  for (const paragraph of text.body.split('\n')) {
    if (paragraph.length === 0) {
      lines.push({ glyphs: [], paragraphEnd: true });
      continue;
    }
    const { glyphs } = await shapeRun(paragraph, character, undefined, {
      bold: text.bold,
      italic: text.italic,
    });
    const shaped: ShapedTextGlyph[] = glyphs.map((glyph) => ({
      subpaths: glyph.subpaths,
      advance: glyph.advance,
      isSpace: paragraph[glyph.cluster] === ' ' || paragraph[glyph.cluster] === '\t',
    }));
    lines.push(...wrapGlyphParagraph(text, shaped));
  }
  return lines;
}
