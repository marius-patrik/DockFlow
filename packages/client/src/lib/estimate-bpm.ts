import type { BpmResult } from './music-analysis';
import { clamp01 } from './music-analysis-clamp01';
import { round2 } from './music-analysis-round2';
import { onsetEnvelope } from './onset-envelope';

export function estimateBpm(samples: Float32Array, sampleRate: number): BpmResult | null {
  const hopMs = 10;
  const envelope = onsetEnvelope(samples, sampleRate, hopMs);
  if (envelope.length < 200) return null;
  const minLag = Math.round(60_000 / 200 / hopMs); // 200 BPM
  const maxLag = Math.round(60_000 / 40 / hopMs); // 40 BPM
  let bestLag = 0;
  let bestScore = -Infinity;
  let zeroScore = 0;
  for (const value of envelope) zeroScore += value * value;
  if (zeroScore <= 0) return null;
  for (let lag = minLag; lag <= maxLag && lag < envelope.length; lag++) {
    let score = 0;
    for (let i = lag; i < envelope.length; i++)
      score += (envelope[i] ?? 0) * (envelope[i - lag] ?? 0);
    // Mild prior favouring the 70-180 BPM range over octave errors.
    const bpm = 60_000 / (lag * hopMs);
    const prior = bpm >= 70 && bpm <= 180 ? 1 : 0.82;
    score = (score / (envelope.length - lag)) * prior;
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
  }
  if (!bestLag) return null;
  // Parabolic interpolation around the peak for sub-hop precision.
  const scoreAt = (lag: number) => {
    let score = 0;
    for (let i = lag; i < envelope.length; i++)
      score += (envelope[i] ?? 0) * (envelope[i - lag] ?? 0);
    return score / Math.max(1, envelope.length - lag);
  };
  const before = scoreAt(bestLag - 1);
  const peak = scoreAt(bestLag);
  const after = scoreAt(bestLag + 1);
  const denom = before - 2 * peak + after;
  const shift = denom !== 0 ? (0.5 * (before - after)) / denom : 0;
  const bpm = 60_000 / ((bestLag + shift) * hopMs);
  const confidence = clamp01(peak / (zeroScore / envelope.length));
  return { bpm: Math.round(bpm * 10) / 10, confidence: round2(confidence) };
}
