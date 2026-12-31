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
