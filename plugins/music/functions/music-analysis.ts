/**
 * Pure server audio-analysis logic for the Music panel (slice 11,
 * .agents/requirements/music-app.md): loudness parsing (ffmpeg loudnorm JSON),
 * BPM detection (onset-envelope autocorrelation), musical key
 * detection (chromagram + Krumhansl profiles, Camelot notation),
 * energy/danceability/valence estimation, and silence/segment
 * detection over decoded mono PCM. Shared by the server analysis
 * procedures (auto-MCP) and .dev/scripts/music-analysis-smoke.ts.
 * No new dependencies; estimation is heuristic and labelled as such.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
export interface LoudnessResult {
  integratedLufs: number;
  truePeakDb: number;
  loudnessRangeLu: number;
  thresholdLufs: number;
  /** Gain in dB to reach the -14 LUFS streaming target, peak-capped. */
  normalisationGainDb: number;
}

export function parseLoudnormJson(text: string): LoudnessResult | null {
  const match = text.match(/\{[^{}]*"input_i"[^{}]*\}/s);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]) as Record<string, string>;
    const integratedLufs = Number(parsed.input_i);
    const truePeakDb = Number(parsed.input_tp);
    if (!Number.isFinite(integratedLufs) || !Number.isFinite(truePeakDb)) return null;
    const gain = Math.min(-14 - integratedLufs, -1 - truePeakDb);
    return {
      integratedLufs: round2(integratedLufs),
      truePeakDb: round2(truePeakDb),
      loudnessRangeLu: round2(Number(parsed.input_lra) || 0),
      thresholdLufs: round2(Number(parsed.input_thresh) || 0),
      normalisationGainDb: round2(gain),
    };
  } catch (error) {
    ignoreCaughtError(
      'parse loudnorm json',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return null;
  }
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** Onset envelope: positive energy increase per hop, mean-removed. */
export function onsetEnvelope(samples: Float32Array, sampleRate: number, hopMs = 10): number[] {
  const hop = Math.max(1, Math.round((sampleRate * hopMs) / 1000));
  const frames = Math.floor(samples.length / hop);
  const energy: number[] = [];
  for (let frame = 0; frame < frames; frame++) {
    let sum = 0;
    const start = frame * hop;
    for (let i = start; i < start + hop; i++) sum += (samples[i] ?? 0) ** 2;
    energy.push(Math.sqrt(sum / hop));
  }
  const envelope: number[] = [];
  for (let frame = 0; frame < frames; frame++) {
    envelope.push(Math.max(0, (energy[frame] ?? 0) - (energy[frame - 1] ?? 0)));
  }
  const mean = envelope.reduce((a, b) => a + b, 0) / Math.max(1, envelope.length);
  return envelope.map((value) => value - mean);
}

export interface BpmResult {
  bpm: number;
  confidence: number;
}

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

/** Iterative radix-2 FFT magnitude spectrum of one windowed frame. */
export function fftMagnitudes(frame: Float32Array): Float32Array {
  const size = frame.length;
  const real = new Float64Array(size);
  const imag = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));
    real[i] = (frame[i] ?? 0) * window;
  }
  for (let i = 1, j = 0; i < size; i++) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j] ?? 0, real[i] ?? 0];
      [imag[i], imag[j]] = [imag[j] ?? 0, imag[i] ?? 0];
    }
  }
  for (let length = 2; length <= size; length <<= 1) {
    const angle = (-2 * Math.PI) / length;
    const wReal = Math.cos(angle);
    const wImag = Math.sin(angle);
    for (let i = 0; i < size; i += length) {
      let curReal = 1;
      let curImag = 0;
      for (let j = 0; j < length / 2; j++) {
        const even = i + j;
        const odd = i + j + length / 2;
        const oddReal = (real[odd] ?? 0) * curReal - (imag[odd] ?? 0) * curImag;
        const oddImag = (real[odd] ?? 0) * curImag + (imag[odd] ?? 0) * curReal;
        real[odd] = (real[even] ?? 0) - oddReal;
        imag[odd] = (imag[even] ?? 0) - oddImag;
        real[even] = (real[even] ?? 0) + oddReal;
        imag[even] = (imag[even] ?? 0) + oddImag;
        const nextReal = curReal * wReal - curImag * wImag;
        curImag = curReal * wImag + curImag * wReal;
        curReal = nextReal;
      }
    }
  }
  const magnitudes = new Float32Array(size / 2);
  for (let i = 0; i < size / 2; i++) magnitudes[i] = Math.hypot(real[i] ?? 0, imag[i] ?? 0);
  return magnitudes;
}

/** Pitch-class energy (C=0 .. B=11) accumulated over the whole track. */
export function chromagram(samples: Float32Array, sampleRate: number): number[] {
  const frameSize = 4096;
  const hop = 2048;
  const chroma = new Array<number>(12).fill(0);
  const frame = new Float32Array(frameSize);
  for (let start = 0; start + frameSize <= samples.length; start += hop) {
    frame.set(samples.subarray(start, start + frameSize));
    const magnitudes = fftMagnitudes(frame);
    for (let bin = 1; bin < magnitudes.length; bin++) {
      const freq = (bin * sampleRate) / frameSize;
      if (freq < 55 || freq > 4000) continue;
      const midi = 69 + 12 * Math.log2(freq / 440);
      const pitchClass = ((Math.round(midi) % 12) + 12) % 12;
      chroma[pitchClass] = (chroma[pitchClass] ?? 0) + (magnitudes[bin] ?? 0);
    }
  }
  const total = chroma.reduce((a, b) => a + b, 0);
  return total > 0 ? chroma.map((value) => value / total) : chroma;
}

export const MAJOR_PROFILE = [
  6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88,
];
export const MINOR_PROFILE = [
  6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17,
];
export const KEY_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
/** Camelot wheel codes by pitch class (C=0) for major (B) and minor (A). */
export const CAMELOT_MAJOR = [
  '8B',
  '3B',
  '10B',
  '5B',
  '12B',
  '7B',
  '2B',
  '9B',
  '4B',
  '11B',
  '6B',
  '1B',
];
export const CAMELOT_MINOR = [
  '5A',
  '12A',
  '7A',
  '2A',
  '9A',
  '4A',
  '11A',
  '6A',
  '1A',
  '8A',
  '3A',
  '10A',
];

export function camelotFor(pitchClass: number, mode: 'major' | 'minor'): string {
  return (mode === 'major' ? CAMELOT_MAJOR : CAMELOT_MINOR)[pitchClass] ?? '';
}

/** Harmonic-mixing compatibility: same code, +/-1 same letter, or relative major/minor. */
export function camelotCompatible(a: string, b: string): boolean {
  const parse = (code: string) => {
    const match = code.match(/^(\d{1,2})([AB])$/);
    return match ? { num: Number(match[1]), letter: match[2] } : null;
  };
  const left = parse(a);
  const right = parse(b);
  if (!left || !right) return false;
  if (left.num === right.num) return true;
  if (left.letter !== right.letter) return false;
  const diff = Math.abs(left.num - right.num);
  return diff === 1 || diff === 11;
}

export interface KeyResult {
  key: string;
  mode: 'major' | 'minor';
  camelot: string;
  confidence: number;
}

function correlation(a: number[], b: number[]): number {
  const meanA = a.reduce((x, y) => x + y, 0) / a.length;
  const meanB = b.reduce((x, y) => x + y, 0) / b.length;
  let num = 0;
  let denA = 0;
  let denB = 0;
  for (let i = 0; i < a.length; i++) {
    num += ((a[i] ?? 0) - meanA) * ((b[i] ?? 0) - meanB);
    denA += ((a[i] ?? 0) - meanA) ** 2;
    denB += ((b[i] ?? 0) - meanB) ** 2;
  }
  return denA > 0 && denB > 0 ? num / Math.sqrt(denA * denB) : 0;
}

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

export interface EnergyResult {
  energy: number;
  danceability: number;
  valence: number;
  spectralCentroidHz: number;
  rmsDb: number;
}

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

export interface SilenceSegment {
  startSec: number;
  endSec: number;
}

export interface SegmentResult {
  silence: SilenceSegment[];
  introSilenceSec: number;
  outroSilenceSec: number;
  /** Energy change points (seconds) — candidate section/chorus markers. */
  sectionMarkersSec: number[];
}

export function detectSegments(samples: Float32Array, sampleRate: number): SegmentResult {
  const windowSec = 0.25;
  const window = Math.max(1, Math.round(sampleRate * windowSec));
  const windows = Math.floor(samples.length / window);
  const levels: number[] = [];
  for (let w = 0; w < windows; w++) {
    let sum = 0;
    for (let i = w * window; i < (w + 1) * window; i++) sum += (samples[i] ?? 0) ** 2;
    levels.push(Math.sqrt(sum / window));
  }
  const peak = Math.max(...levels, 0);
  const threshold = peak * 10 ** (-45 / 20);
  const silence: SilenceSegment[] = [];
  let runStart: number | null = null;
  for (let w = 0; w <= windows; w++) {
    const quiet = w < windows && (levels[w] ?? 0) <= threshold;
    if (quiet && runStart === null) runStart = w;
    if (!quiet && runStart !== null) {
      if ((w - runStart) * windowSec >= 0.5)
        silence.push({ startSec: round2(runStart * windowSec), endSec: round2(w * windowSec) });
      runStart = null;
    }
  }
  const durationSec = samples.length / sampleRate;
  const intro = silence.find((segment) => segment.startSec === 0);
  const outro = silence.find((segment) => segment.endSec >= durationSec - windowSec);
  // Section markers: sustained level shift between neighbouring 4 s means.
  const markers: number[] = [];
  const span = Math.round(4 / windowSec);
  for (let w = span; w + span <= windows; w++) {
    const before = levels.slice(w - span, w).reduce((a, b) => a + b, 0) / span;
    const after = levels.slice(w, w + span).reduce((a, b) => a + b, 0) / span;
    if (
      before > threshold &&
      after > threshold &&
      Math.abs(after - before) / Math.max(before, after) > 0.45
    ) {
      const at = round2(w * windowSec);
      if (markers.length === 0 || at - (markers[markers.length - 1] ?? 0) >= 8) markers.push(at);
    }
  }
  return {
    silence,
    introSilenceSec: intro ? intro.endSec : 0,
    outroSilenceSec: outro ? round2(durationSec - outro.startSec) : 0,
    sectionMarkersSec: markers.slice(0, 32),
  };
}

export interface TrackAnalysis {
  bpm: number | null;
  bpmConfidence: number | null;
  key: string | null;
  mode: 'major' | 'minor' | null;
  camelot: string | null;
  keyConfidence: number | null;
  energy: number;
  danceability: number;
  valence: number;
  spectralCentroidHz: number;
  rmsDb: number;
  silence: SilenceSegment[];
  introSilenceSec: number;
  outroSilenceSec: number;
  sectionMarkersSec: number[];
}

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
