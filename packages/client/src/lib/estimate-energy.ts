import { fftMagnitudes } from './fft-magnitudes';
import type { BpmResult, EnergyResult, KeyResult } from './music-analysis';
import { clamp01 } from './music-analysis-clamp01';
import { round2 } from './music-analysis-round2';

export function estimateEnergy(
  samples: Float32Array,
  sampleRate: number,
  bpm: BpmResult | null,
  key: KeyResult | null,
): EnergyResult {
  let sumSquares = 0;
  for (const sample of samples) sumSquares += sample * sample;
  const rms = Math.sqrt(sumSquares / Math.max(1, samples.length));
  const rmsDb = rms > 0 ? 20 * Math.log10(rms) : -Infinity;
  // Spectral centroid over a few frames spread through the track.
  const frameSize = 4096;
  const frame = new Float32Array(frameSize);
  let weighted = 0;
  let total = 0;
  const frames = 24;
  for (let f = 0; f < frames; f++) {
    const start = Math.floor(((samples.length - frameSize) * f) / Math.max(1, frames - 1));
    if (start < 0) break;
    frame.set(samples.subarray(start, start + frameSize));
    const magnitudes = fftMagnitudes(frame);
    for (let bin = 1; bin < magnitudes.length; bin++) {
      const freq = (bin * sampleRate) / frameSize;
      weighted += freq * (magnitudes[bin] ?? 0);
      total += magnitudes[bin] ?? 0;
    }
  }
  const centroid = total > 0 ? weighted / total : 0;
  const loudnessScore = clamp01((rmsDb + 36) / 30);
  const brightnessScore = clamp01(centroid / 6000);
  const tempoScore = bpm ? clamp01((bpm.bpm - 60) / 120) : 0.4;
  const energy = clamp01(0.5 * loudnessScore + 0.25 * brightnessScore + 0.25 * tempoScore);
  const danceability = bpm
    ? clamp01(0.55 * bpm.confidence + 0.45 * (1 - Math.abs(bpm.bpm - 122) / 90))
    : clamp01(0.3 * energy);
  const valence = clamp01(
    0.4 * brightnessScore + 0.3 * tempoScore + (key?.mode === 'major' ? 0.3 : 0.08),
  );
  return {
    energy: round2(energy),
    danceability: round2(danceability),
    valence: round2(valence),
    spectralCentroidHz: Math.round(centroid),
    rmsDb: round2(Number.isFinite(rmsDb) ? rmsDb : -96),
  };
}
