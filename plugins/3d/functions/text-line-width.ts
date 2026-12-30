import type { ShapedTextGlyph } from './evaluate-text';
import { glyphAdvance } from './evaluate-text-glyph-advance';
import type { BlenderText } from './scene-types';

export function textLineWidth(text: BlenderText, glyphs: ShapedTextGlyph[]): number {
  return glyphs.reduce((sum, glyph) => sum + glyphAdvance(text, glyph), 0);
}
