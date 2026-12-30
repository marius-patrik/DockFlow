import type { ShapedTextGlyph } from './evaluate-text';
import type { BlenderText } from './scene-types';

export const glyphAdvance = (text: BlenderText, glyph: ShapedTextGlyph) =>
  glyph.advance * text.size * text.characterSpacing * (glyph.isSpace ? text.wordSpacing : 1);
