import type { InkStroke } from './draw';
import { GLYPHS, MATH_GLYPHS, type RecognitionCandidate } from './draw-recognition';
import { recognizeGlyph } from './draw-recognition-recognize-glyph';

/** Ink to Math: ranked symbol candidates for the given strokes. */
export function recognizeMath(strokes: InkStroke[]): RecognitionCandidate[] {
  const digits = Object.fromEntries(Object.entries(GLYPHS).filter(([k]) => /[0-9]/.test(k)));
  return recognizeGlyph(strokes, { ...MATH_GLYPHS, ...digits });
}
