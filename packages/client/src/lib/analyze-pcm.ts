import { detectSegments } from './detect-segments';
import { estimateBpm } from './estimate-bpm';
import { estimateEnergy } from './estimate-energy';
import { estimateKey } from './estimate-key';
import type { TrackAnalysis } from './music-analysis';

export function analyzePcm(samples: Float32Array, sampleRate: number): TrackAnalysis {
  const bpm = estimateBpm(samples, sampleRate);
  const key = estimateKey(samples, sampleRate);
  const energy = estimateEnergy(samples, sampleRate, bpm, key);
  const segments = detectSegments(samples, sampleRate);
  return {
    bpm: bpm?.bpm ?? null,
    bpmConfidence: bpm?.confidence ?? null,
    key: key?.key ?? null,
    mode: key?.mode ?? null,
    camelot: key?.camelot ?? null,
    keyConfidence: key?.confidence ?? null,
    ...energy,
    ...segments,
  };
}
