import {
  DEFAULT_DSP_PREFS,
  type OutputVolumes,
  type PlaybackDspPrefs,
} from './music-playback-engine';

export type { OutputVolumes, PlaybackDspPrefs };

export const EQ_FREQUENCIES = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export const EQ_GAIN_LIMIT_DB = 12;

export const EQ_PRESETS: Record<string, number[]> = {
  flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  bass: [6, 5, 4, 2, 0, 0, 0, 0, 0, 0],
  treble: [0, 0, 0, 0, 0, 0, 2, 4, 5, 6],
  vocal: [-2, -2, -1, 2, 4, 4, 3, 1, 0, -1],
  rock: [5, 4, 2, 0, -1, 0, 2, 3, 4, 5],
  jazz: [3, 2, 1, 2, -1, -1, 0, 2, 3, 4],
  classical: [4, 3, 2, 1, -1, -1, 0, 2, 3, 4],
  night: [2, 2, 1, 0, 0, 0, 0, -1, -2, -3],
};

export const SPEED_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3] as const;

export interface AbLoop {
  aSec: number | null;
  bSec: number | null;
}

export type SleepTimer =
  | { kind: 'minutes'; endsAtMs: number }
  | { kind: 'end-of-track' }
  | { kind: 'end-of-context' }
  | null;

export interface PlaybackPrefs extends PlaybackDspPrefs {
  volume: number;
  muted: boolean;
  speed: number;
  eqGains: number[];
  outputVolumes: OutputVolumes;
}

export const DEFAULT_PLAYBACK_PREFS: PlaybackPrefs = {
  ...DEFAULT_DSP_PREFS,
  volume: 1,
  muted: false,
  speed: 1,
  eqGains: [...(EQ_PRESETS.flat ?? [])],
  outputVolumes: {},
};
export { seekTarget } from '../../../packages/client/src/lib/seek-target';
export { sleepTimerExpired } from '../../../packages/client/src/lib/sleep-timer-expired';
