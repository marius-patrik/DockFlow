import { camelotFor } from './camelot-for';
import { chromagram } from './chromagram';
import { KEY_NAMES, type KeyResult, MAJOR_PROFILE, MINOR_PROFILE } from './music-analysis';
import { clamp01 } from './music-analysis-clamp01';
import { correlation } from './music-analysis-correlation';
import { round2 } from './music-analysis-round2';

export function estimateKey(samples: Float32Array, sampleRate: number): KeyResult | null {
  const chroma = chromagram(samples, sampleRate);
  if (chroma.every((value) => value === 0)) return null;
  let best: KeyResult | null = null;
  let second = -Infinity;
  for (let root = 0; root < 12; root++) {
    for (const mode of ['major', 'minor'] as const) {
      const profile = mode === 'major' ? MAJOR_PROFILE : MINOR_PROFILE;
      const rotated = profile.map((_, i) => profile[(i - root + 12) % 12] ?? 0);
      const score = correlation(chroma, rotated);
      if (!best || score > best.confidence) {
        second = best?.confidence ?? second;
        best = {
          key: KEY_NAMES[root] ?? 'C',
          mode,
          camelot: camelotFor(root, mode),
          confidence: score,
        };
      } else if (score > second) {
        second = score;
      }
    }
  }
  if (!best) return null;
  return {
    ...best,
    confidence: round2(clamp01((best.confidence - Math.max(0, second)) * 2 + best.confidence / 2)),
  };
}
