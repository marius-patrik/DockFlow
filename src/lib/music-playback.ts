/** Pure playback-engine logic for the Music panel (slice 4). */
import {
  DEFAULT_DSP_PREFS,
  normaliseDspPrefs,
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

export function clampEqGains(gains: readonly number[]): number[] {
  return EQ_FREQUENCIES.map((_, i) => {
    const value = gains[i] ?? 0;
    return Math.max(-EQ_GAIN_LIMIT_DB, Math.min(EQ_GAIN_LIMIT_DB, value));
  });
}

export function eqPresetName(gains: readonly number[]): string {
  const clamped = clampEqGains(gains);
  for (const [name, preset] of Object.entries(EQ_PRESETS)) {
    if (preset.every((value, i) => value === clamped[i])) return name;
  }
  return 'custom';
}

export const SPEED_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3] as const;

export function clampSpeed(speed: number): number {
  return Math.max(0.5, Math.min(3, speed));
}

export function clampVolume(volume: number): number {
  return Math.max(0, Math.min(1, volume));
}

/** Seek target in seconds, clamped to [0, duration] when duration is known. */
export function seekTarget(currentSec: number, deltaSec: number, durationSec: number): number {
  const target = Math.max(0, currentSec + deltaSec);
  return Number.isFinite(durationSec) && durationSec > 0 ? Math.min(target, durationSec) : target;
}

export interface AbLoop {
  aSec: number | null;
  bSec: number | null;
}

/** Next A-B loop state when the user taps the loop button at `atSec`. */
export function advanceAbLoop(loop: AbLoop, atSec: number): AbLoop {
  if (loop.aSec == null) return { aSec: atSec, bSec: null };
  if (loop.bSec == null) {
    return atSec > loop.aSec ? { aSec: loop.aSec, bSec: atSec } : { aSec: atSec, bSec: null };
  }
  return { aSec: null, bSec: null };
}

/** Seconds to jump back to, or null when playback should continue. */
export function abLoopJump(loop: AbLoop, atSec: number): number | null {
  if (loop.aSec == null || loop.bSec == null) return null;
  return atSec >= loop.bSec ? loop.aSec : null;
}

export type SleepTimer =
  | { kind: 'minutes'; endsAtMs: number }
  | { kind: 'end-of-track' }
  | { kind: 'end-of-context' }
  | null;

export function sleepTimerFromMinutes(minutes: number, nowMs: number): SleepTimer {
  return minutes > 0 ? { kind: 'minutes', endsAtMs: nowMs + minutes * 60_000 } : null;
}

export function sleepTimerExpired(timer: SleepTimer, nowMs: number): boolean {
  return timer?.kind === 'minutes' && nowMs >= timer.endsAtMs;
}

export function sleepTimerRemainingMs(timer: SleepTimer, nowMs: number): number | null {
  return timer?.kind === 'minutes' ? Math.max(0, timer.endsAtMs - nowMs) : null;
}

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

export function parsePlaybackPrefs(raw: string | null): PlaybackPrefs {
  if (!raw)
    return { ...DEFAULT_PLAYBACK_PREFS, eqGains: [...(EQ_PRESETS.flat ?? [])], outputVolumes: {} };
  try {
    const parsed = JSON.parse(raw) as Partial<PlaybackPrefs>;
    return {
      ...normaliseDspPrefs(parsed),
      volume: clampVolume(typeof parsed.volume === 'number' ? parsed.volume : 1),
      muted: parsed.muted === true,
      speed: clampSpeed(typeof parsed.speed === 'number' ? parsed.speed : 1),
      eqGains: clampEqGains(
        Array.isArray(parsed.eqGains) ? parsed.eqGains : (EQ_PRESETS.flat ?? []),
      ),
      outputVolumes:
        parsed.outputVolumes && typeof parsed.outputVolumes === 'object'
          ? (parsed.outputVolumes as OutputVolumes)
          : {},
    };
  } catch {
    return { ...DEFAULT_PLAYBACK_PREFS, eqGains: [...(EQ_PRESETS.flat ?? [])], outputVolumes: {} };
  }
}
