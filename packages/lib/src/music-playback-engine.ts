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

export interface OutputVolume {
  volume: number;
  muted: boolean;
}

export type OutputVolumes = Record<string, OutputVolume>;
