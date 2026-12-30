/**
 * Music slice 10 pure logic: visualizer modes/presets, spectrum bar
 * aggregation, level/beat measurement, artwork palette extraction,
 * waveform peaks, and per-track lyrics offset. No DOM/WebAudio here so
 * the panel canvas and the server waveform procedure share one engine.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export type VisualizerMode = 'spectrum' | 'waveform' | 'oscilloscope' | 'aurora' | 'ambient';
export const VISUALIZER_MODES: VisualizerMode[] = [
  'spectrum',
  'waveform',
  'oscilloscope',
  'aurora',
  'ambient',
];

export interface VisualizerPrefs {
  mode: VisualizerMode;
  /** frames-per-second cap; 0 = display rate */
  fpsCap: number;
  /** analyser FFT size (power of two, 512..8192) */
  fftSize: number;
  /** colour source: extracted artwork palette or theme accent */
  palette: 'artwork' | 'accent';
  notifyOnTrackChange: boolean;
}

export const DEFAULT_VISUALIZER_PREFS: VisualizerPrefs = {
  mode: 'spectrum',
  fpsCap: 60,
  fftSize: 2048,
  palette: 'artwork',
  notifyOnTrackChange: false,
};

export interface VisualizerPreset {
  id: string;
  mode: VisualizerMode;
  fpsCap: number;
  fftSize: number;
  palette: VisualizerPrefs['palette'];
}

export const VISUALIZER_PRESETS: VisualizerPreset[] = [
  { id: 'spectrum', mode: 'spectrum', fpsCap: 60, fftSize: 2048, palette: 'artwork' },
  { id: 'waveform', mode: 'waveform', fpsCap: 60, fftSize: 4096, palette: 'accent' },
  { id: 'oscilloscope', mode: 'oscilloscope', fpsCap: 60, fftSize: 2048, palette: 'accent' },
  { id: 'aurora', mode: 'aurora', fpsCap: 30, fftSize: 1024, palette: 'artwork' },
  { id: 'ambient', mode: 'ambient', fpsCap: 12, fftSize: 512, palette: 'artwork' },
];

const FFT_SIZES = [512, 1024, 2048, 4096, 8192];

export function parseVisualizerPrefs(raw: string | null | undefined): VisualizerPrefs {
  if (!raw) return { ...DEFAULT_VISUALIZER_PREFS };
  try {
    const parsed = JSON.parse(raw) as Partial<VisualizerPrefs>;
    return {
      mode: VISUALIZER_MODES.includes(parsed.mode as VisualizerMode)
        ? (parsed.mode as VisualizerMode)
        : DEFAULT_VISUALIZER_PREFS.mode,
      fpsCap:
        typeof parsed.fpsCap === 'number' && Number.isFinite(parsed.fpsCap)
          ? Math.min(120, Math.max(0, Math.round(parsed.fpsCap)))
          : DEFAULT_VISUALIZER_PREFS.fpsCap,
      fftSize: FFT_SIZES.includes(parsed.fftSize as number)
        ? (parsed.fftSize as number)
        : DEFAULT_VISUALIZER_PREFS.fftSize,
      palette: parsed.palette === 'accent' ? 'accent' : 'artwork',
      notifyOnTrackChange: parsed.notifyOnTrackChange === true,
    };
  } catch {
    return { ...DEFAULT_VISUALIZER_PREFS };
  }
}

/**
 * Aggregate linear FFT magnitude bins (0..255) into `bars` log-spaced
 * bands between ~30 Hz and Nyquist, normalised 0..1. Log spacing is
 * what makes a spectrum look musical instead of all-bass.
 */
export function spectrumBars(
  bins: ArrayLike<number>,
  bars: number,
  sampleRate = 48000,
  fftSize = 2048,
): number[] {
  const count = Math.max(1, Math.min(256, Math.floor(bars)));
  const out = new Array<number>(count).fill(0);
  if (!bins.length) return out;
  const hzPerBin = sampleRate / fftSize;
  const minHz = 30;
  const maxHz = sampleRate / 2;
  for (let bar = 0; bar < count; bar++) {
    const startHz = minHz * (maxHz / minHz) ** (bar / count);
    const endHz = minHz * (maxHz / minHz) ** ((bar + 1) / count);
    const startBin = Math.max(0, Math.floor(startHz / hzPerBin));
    const endBin = Math.min(bins.length, Math.max(startBin + 1, Math.ceil(endHz / hzPerBin)));
    let peak = 0;
    for (let bin = startBin; bin < endBin; bin++) peak = Math.max(peak, bins[bin] ?? 0);
    out[bar] = Math.min(1, peak / 255);
  }
  return out;
}

/** RMS + peak of a time-domain frame (bytes centred on 128, or floats -1..1). */
export function frameLevels(
  frame: ArrayLike<number>,
  byteFrame = true,
): { rms: number; peak: number } {
  if (!frame.length) return { rms: 0, peak: 0 };
  let sum = 0;
  let peak = 0;
  for (let i = 0; i < frame.length; i++) {
    const value = byteFrame ? ((frame[i] ?? 128) - 128) / 128 : (frame[i] ?? 0);
    sum += value * value;
    peak = Math.max(peak, Math.abs(value));
  }
  return { rms: Math.min(1, Math.sqrt(sum / frame.length)), peak: Math.min(1, peak) };
}

/**
 * Beat pulse 0..1: how far the current bass energy sits above its
 * rolling average. Stateless — caller keeps the average.
 */
export function beatPulse(bassEnergy: number, rollingAverage: number): number {
  if (rollingAverage <= 0.01) return 0;
  return Math.min(1, Math.max(0, (bassEnergy / rollingAverage - 1.15) / 0.85));
}

export function bassEnergy(bars: ArrayLike<number>): number {
  const count = Math.max(1, Math.floor(bars.length / 6));
  let sum = 0;
  for (let i = 0; i < count; i++) sum += bars[i] ?? 0;
  return sum / count;
}

export interface ArtworkPalette {
  dominant: string;
  vibrant: string;
  muted: string;
  /** readable foreground on `dominant` */
  onDominant: string;
}

function rgbToHex(r: number, g: number, b: number): string {
  const part = (value: number) =>
    Math.round(Math.min(255, Math.max(0, value)))
      .toString(16)
      .padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

/**
 * Palette from raw RGBA pixels (artwork downscaled by the caller):
 * dominant = most common quantised colour, vibrant = most saturated
 * reasonably-common colour, muted = average. Transparent and near
 * black/white pixels are skipped for dominant/vibrant.
 */
export function artworkPalette(pixels: ArrayLike<number>): ArtworkPalette | null {
  const buckets = new Map<string, { r: number; g: number; b: number; count: number }>();
  let totalR = 0;
  let totalG = 0;
  let totalB = 0;
  let total = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const alpha = pixels[i + 3] ?? 255;
    if (alpha < 128) continue;
    const r = pixels[i] ?? 0;
    const g = pixels[i + 1] ?? 0;
    const b = pixels[i + 2] ?? 0;
    totalR += r;
    totalG += g;
    totalB += b;
    total++;
    const lightness = (Math.max(r, g, b) + Math.min(r, g, b)) / 2 / 255;
    if (lightness < 0.04 || lightness > 0.96) continue;
    const key = `${r >> 4},${g >> 4},${b >> 4}`;
    const bucket = buckets.get(key) ?? { r: 0, g: 0, b: 0, count: 0 };
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    bucket.count++;
    buckets.set(key, bucket);
  }
  if (!total || !buckets.size) return null;
  const entries = [...buckets.values()].map((bucket) => ({
    r: bucket.r / bucket.count,
    g: bucket.g / bucket.count,
    b: bucket.b / bucket.count,
    count: bucket.count,
  }));
  const dominant = entries.reduce((best, entry) => (entry.count > best.count ? entry : best));
  const saturation = (entry: { r: number; g: number; b: number }) => {
    const max = Math.max(entry.r, entry.g, entry.b);
    const min = Math.min(entry.r, entry.g, entry.b);
    return max === 0 ? 0 : (max - min) / max;
  };
  const vibrant = entries
    .filter((entry) => entry.count >= total * 0.01)
    .reduce(
      (best, entry) =>
        saturation(entry) * Math.sqrt(entry.count) > saturation(best) * Math.sqrt(best.count)
          ? entry
          : best,
      dominant,
    );
  const luminance = (0.2126 * dominant.r + 0.7152 * dominant.g + 0.0722 * dominant.b) / 255;
  return {
    dominant: rgbToHex(dominant.r, dominant.g, dominant.b),
    vibrant: rgbToHex(vibrant.r, vibrant.g, vibrant.b),
    muted: rgbToHex(totalR / total, totalG / total, totalB / total),
    onDominant: luminance > 0.55 ? '#111111' : '#ffffff',
  };
}

/**
 * Waveform overview peaks: max-absolute per bucket from interleaved or
 * mono PCM samples (float -1..1 or int16 when `int16`), normalised so
 * the loudest bucket is 1 (silence stays 0).
 */
export function waveformPeaks(samples: ArrayLike<number>, buckets = 240, int16 = false): number[] {
  const count = Math.max(1, Math.min(2000, Math.floor(buckets)));
  const out = new Array<number>(count).fill(0);
  if (!samples.length) return out;
  const perBucket = samples.length / count;
  let loudest = 0;
  for (let bucket = 0; bucket < count; bucket++) {
    const start = Math.floor(bucket * perBucket);
    const end = Math.min(samples.length, Math.max(start + 1, Math.floor((bucket + 1) * perBucket)));
    let peak = 0;
    for (let i = start; i < end; i++) {
      const value = Math.abs(samples[i] ?? 0) / (int16 ? 32768 : 1);
      if (value > peak) peak = value;
    }
    out[bucket] = peak;
    if (peak > loudest) loudest = peak;
  }
  if (loudest > 0)
    for (let i = 0; i < count; i++) out[i] = Math.round(((out[i] ?? 0) / loudest) * 1000) / 1000;
  return out;
}

/** Lyrics offset (ms) remembered per track key in a JSON record. */
export function parseLyricsOffsets(raw: string | null | undefined): Record<string, number> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, number> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'number' && Number.isFinite(value))
        out[key] = Math.min(30_000, Math.max(-30_000, Math.round(value)));
    }
    return out;
  } catch (error) {
    ignoreCaughtError(
      'parse lyrics offsets',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return {};
  }
}

export function withLyricsOffset(
  offsets: Record<string, number>,
  key: string,
  offsetMs: number,
): Record<string, number> {
  const next = { ...offsets };
  const clamped = Math.min(30_000, Math.max(-30_000, Math.round(offsetMs)));
  if (clamped === 0) delete next[key];
  else next[key] = clamped;
  return next;
}

export function lyricsOffsetKey(artist: string, title: string): string {
  return `${artist.trim().toLowerCase()}|${title.trim().toLowerCase()}`;
}
