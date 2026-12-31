import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { PartialUndefined } from '@dockflow/lib/omit-undefined';

export type ReplayGainMode = 'off' | 'track' | 'album';

export interface PlaybackDspPrefs {
  replayGainMode: ReplayGainMode;
  preampDb: number;
  bassDb: number;
  trebleDb: number;
  /** -1 (left) .. 1 (right). */
  balance: number;
  mono: boolean;
  nightMode: boolean;
  /** Preview mode: advance after this many seconds; 0 = off. */
  introSkipSec: number;
}

export const DEFAULT_DSP_PREFS: PlaybackDspPrefs = {
  replayGainMode: 'track',
  preampDb: 0,
  bassDb: 0,
  trebleDb: 0,
  balance: 0,
  mono: false,
  nightMode: false,
  introSkipSec: 0,
};

export interface TrackLoudness {
  replayGainTrackGainDb?: number | null | undefined;
  replayGainTrackPeak?: number | null | undefined;
  replayGainAlbumGainDb?: number | null | undefined;
  replayGainAlbumPeak?: number | null | undefined;
  loudnessLufs?: number | null | undefined;
}

export const LOUDNESS_TARGET_LUFS = -14;

export interface ResolvedGain {
  gainDb: number;
  gainLinear: number;
  source: 'off' | 'replaygain-track' | 'replaygain-album' | 'loudness' | 'preamp-only';
  /** True when peak headroom reduced the requested gain. */
  peakLimited: boolean;
}

export interface DspSpec {
  bass: { type: 'lowshelf'; frequency: number; gainDb: number };
  treble: { type: 'highshelf'; frequency: number; gainDb: number };
  pan: number;
  mono: boolean;
  compressor: {
    enabled: boolean;
    thresholdDb: number;
    ratio: number;
    attackSec: number;
    releaseSec: number;
    kneeDb: number;
  };
}

export interface SeekBarModel {
  playedFraction: number;
  buffered: Array<{ startFraction: number; endFraction: number }>;
  remainingSec: number | null;
  bufferedAheadSec: number;
}

export interface OutputVolume {
  volume: number;
  muted: boolean;
}

export type OutputVolumes = Record<string, OutputVolume>;

export interface ResumeEntry {
  positionSec: number;
  durationSec: number;
  updatedAtMs: number;
}

export type ResumeMap = Record<string, ResumeEntry>;

export const RESUME_CAP = 200;

export type SleepTimerV2 =
  | { kind: 'minutes'; endsAtMs: number }
  | { kind: 'end-of-track' }
  | { kind: 'end-of-context' }
  | null;

export interface RecoveryPlan {
  action: 'retry' | 'skip';
  delayMs: number;
  reason: string;
}

// Restored from origin/dev (packages/client/src/lib/music-playback-engine.ts):
// the strangler copy kept types/constants but dropped these bodies,
// which music components import from this module.

export const clamp = (value: number, min: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;

export function normaliseDspPrefs(
  raw: PartialUndefined<PlaybackDspPrefs> | null | undefined,
): PlaybackDspPrefs {
  const input = raw ?? {};
  return {
    replayGainMode:
      input.replayGainMode === 'off' || input.replayGainMode === 'album'
        ? input.replayGainMode
        : 'track',
    preampDb: clamp(input.preampDb ?? 0, -12, 12, 0),
    bassDb: clamp(input.bassDb ?? 0, -12, 12, 0),
    trebleDb: clamp(input.trebleDb ?? 0, -12, 12, 0),
    balance: clamp(input.balance ?? 0, -1, 1, 0),
    mono: input.mono === true,
    nightMode: input.nightMode === true,
    introSkipSec: clamp(input.introSkipSec ?? 0, 0, 120, 0),
  };
}

/**
 * Peak-safe normalisation gain. ReplayGain tags win for their mode;
 * analysed integrated loudness is the fallback (target −14 LUFS).
 * Gain never pushes the known peak past 1.0.
 */
export function resolvePlaybackGain(
  prefs: Pick<PlaybackDspPrefs, 'replayGainMode' | 'preampDb'>,
  track: TrackLoudness,
): ResolvedGain {
  const preamp = clamp(prefs.preampDb, -12, 12, 0);
  if (prefs.replayGainMode === 'off') {
    return { gainDb: preamp, gainLinear: 10 ** (preamp / 20), source: 'off', peakLimited: false };
  }
  let requested: number | null = null;
  let peak: number | null = null;
  let source: ResolvedGain['source'] = 'preamp-only';
  const tagGain =
    prefs.replayGainMode === 'album' ? track.replayGainAlbumGainDb : track.replayGainTrackGainDb;
  const tagPeak =
    prefs.replayGainMode === 'album' ? track.replayGainAlbumPeak : track.replayGainTrackPeak;
  if (typeof tagGain === 'number' && Number.isFinite(tagGain)) {
    requested = tagGain;
    peak = typeof tagPeak === 'number' && tagPeak > 0 ? tagPeak : null;
    source = prefs.replayGainMode === 'album' ? 'replaygain-album' : 'replaygain-track';
  } else if (typeof track.loudnessLufs === 'number' && Number.isFinite(track.loudnessLufs)) {
    requested = LOUDNESS_TARGET_LUFS - track.loudnessLufs;
    source = 'loudness';
  }
  let gainDb = clamp((requested ?? 0) + preamp, -24, 24, 0);
  let peakLimited = false;
  if (peak !== null) {
    const maxDb = -20 * Math.log10(peak);
    if (gainDb > maxDb) {
      gainDb = maxDb;
      peakLimited = true;
    }
  }
  return {
    gainDb: Math.round(gainDb * 100) / 100,
    gainLinear: 10 ** (gainDb / 20),
    source,
    peakLimited,
  };
}

export function dspSpec(prefs: PlaybackDspPrefs): DspSpec {
  const p = normaliseDspPrefs(prefs);
  return {
    bass: { type: 'lowshelf', frequency: 200, gainDb: p.bassDb },
    treble: { type: 'highshelf', frequency: 4000, gainDb: p.trebleDb },
    pan: p.mono ? 0 : p.balance,
    mono: p.mono,
    compressor: p.nightMode
      ? { enabled: true, thresholdDb: -28, ratio: 6, attackSec: 0.01, releaseSec: 0.3, kneeDb: 18 }
      : { enabled: false, thresholdDb: 0, ratio: 1, attackSec: 0.003, releaseSec: 0.25, kneeDb: 0 },
  };
}

export function normaliseBufferedRanges(
  ranges: readonly (readonly [number, number])[],
  durationSec: number,
): Array<[number, number]> {
  const clean = ranges
    .filter(([start, end]) => Number.isFinite(start) && Number.isFinite(end) && end > start)
    .map(([start, end]): [number, number] => [
      Math.max(0, start),
      durationSec > 0 ? Math.min(end, durationSec) : end,
    ])
    .filter(([start, end]) => end > start)
    .sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const range of clean) {
    const last = merged[merged.length - 1];
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push([...range]);
  }
  return merged;
}

export function seekBarModel(input: {
  positionSec: number;
  durationSec: number;
  buffered: readonly (readonly [number, number])[];
}): SeekBarModel {
  const { positionSec, durationSec } = input;
  const ranges = normaliseBufferedRanges(input.buffered, durationSec);
  const ahead = ranges.find(([start, end]) => positionSec >= start - 0.25 && positionSec <= end);
  return {
    playedFraction: durationSec > 0 ? Math.max(0, Math.min(1, positionSec / durationSec)) : 0,
    buffered:
      durationSec > 0
        ? ranges.map(([start, end]) => ({
            startFraction: start / durationSec,
            endFraction: end / durationSec,
          }))
        : [],
    remainingSec: durationSec > 0 ? Math.max(0, durationSec - positionSec) : null,
    bufferedAheadSec: ahead ? Math.max(0, ahead[1] - positionSec) : 0,
  };
}

/** Resume only long-form content, and only meaningfully into it. */
export function shouldResume(entry: ResumeEntry | undefined, kind: 'track' | 'episode'): boolean {
  if (!entry) return false;
  const longForm = kind === 'episode' || entry.durationSec >= 600;
  return longForm && entry.positionSec >= 15 && entry.positionSec < entry.durationSec - 15;
}

export function parseResumeMap(raw: string | null): ResumeMap {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, Partial<ResumeEntry>>;
    const out: ResumeMap = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (
        typeof value?.positionSec === 'number' &&
        typeof value?.durationSec === 'number' &&
        value.durationSec > 0
      ) {
        out[key] = {
          positionSec: value.positionSec,
          durationSec: value.durationSec,
          updatedAtMs: typeof value.updatedAtMs === 'number' ? value.updatedAtMs : 0,
        };
      }
    }
    return out;
  } catch (error) {
    ignoreCaughtError('parse resume map', error, 'unparseable JSON is the invalid-input outcome');
    return {};
  }
}
