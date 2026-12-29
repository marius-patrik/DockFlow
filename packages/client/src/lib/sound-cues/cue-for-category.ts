import type { SoundEvent } from './sound-preferences';

export interface CueNote {
  /** Sine frequency in Hz. */
  frequency: number;
  /** Offset from cue start, seconds. */
  start: number;
  /** Note length, seconds (envelope decays inside it). */
  duration: number;
  /** Relative level 0-1 within the cue. */
  level: number;
}

/**
 * The note sequence per event: success rises, error falls, message
 * is one soft note, warning one mid note. Every cue is short
 * (≤ 320 ms) and quiet by construction; the renderer applies the
 * user's volume on top.
 */
export function cueForCategory(event: SoundEvent): CueNote[] {
  switch (event) {
    case 'success':
      return [
        { frequency: 880, start: 0, duration: 0.12, level: 0.7 },
        { frequency: 1318.5, start: 0.09, duration: 0.16, level: 1 },
      ];
    case 'message':
      return [{ frequency: 1046.5, start: 0, duration: 0.14, level: 0.55 }];
    case 'warning':
      return [{ frequency: 659.3, start: 0, duration: 0.18, level: 0.8 }];
    case 'error':
      return [
        { frequency: 220, start: 0, duration: 0.16, level: 1 },
        { frequency: 164.8, start: 0.13, duration: 0.19, level: 1 },
      ];
  }
}

/** Total cue length in seconds, for tests and the renderer. */
export function cueDuration(event: SoundEvent): number {
  return Math.max(...cueForCategory(event).map((note) => note.start + note.duration));
}
