import type { GlyphPos } from './verification';

export function typeDiff(a: GlyphPos[], b: GlyphPos[], tolerance = 0.01) {
  const len = Math.min(a.length, b.length);
  let maxDelta = 0;
  let mismatched = Math.abs(a.length - b.length);
  for (let i = 0; i < len; i++) {
    const glyphA = a[i];
    const glyphB = b[i];
    if (!glyphA || !glyphB) continue;
    const d = Math.hypot(glyphA.x - glyphB.x, glyphA.y - glyphB.y);
    maxDelta = Math.max(maxDelta, d);
    if (d > tolerance || glyphA.char !== glyphB.char) mismatched++;
  }
  return { glyphs: len, mismatched, maxDelta, identical: mismatched === 0 };
}
