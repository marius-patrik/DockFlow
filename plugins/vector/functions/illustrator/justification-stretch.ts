import type { JustificationOptions } from './model';

/** Justification stretch for a line: word/letter/glyph scaling within limits. */
export function justificationStretch(
  naturalWidth: number,
  available: number,
  spaces: number,
  j: JustificationOptions,
): {
  wordSpacingPercent: number;
  letterSpacingPercent: number;
  glyphScalingPercent: number;
  fits: boolean;
} {
  const extra = available - naturalWidth;
  const spaceWidth = spaces > 0 ? naturalWidth / Math.max(1, spaces * 6) : 0;
  const perSpace = spaces > 0 ? extra / spaces : 0;
  const wordPct = spaceWidth > 0 ? 100 + (perSpace / spaceWidth) * 100 : 100;
  const clamped = Math.max(j.wordSpacingMin, Math.min(j.wordSpacingMax, wordPct));
  return {
    wordSpacingPercent: Math.round(clamped * 10) / 10,
    letterSpacingPercent: Math.max(
      j.letterSpacingMin,
      Math.min(j.letterSpacingMax, j.letterSpacingDesired),
    ),
    glyphScalingPercent: Math.max(
      j.glyphScalingMin,
      Math.min(j.glyphScalingMax, j.glyphScalingDesired),
    ),
    fits: wordPct >= j.wordSpacingMin && wordPct <= j.wordSpacingMax,
  };
}
