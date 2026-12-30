import type { InkStroke } from './draw';
import { GLYPHS, type RecognitionCandidate } from './draw-recognition';
import { recognizeGlyph } from './draw-recognition-recognize-glyph';
import { segmentStrokes } from './segment-strokes';

/** Ink to Text: printed capitals/digits, one best char per segment. */
export function recognizeText(strokes: InkStroke[]): {
  text: string;
  characters: RecognitionCandidate[][];
} {
  const characters = segmentStrokes(strokes).map((group) => recognizeGlyph(group, GLYPHS));
  return { text: characters.map((c) => c[0]?.text ?? '').join(''), characters };
}
