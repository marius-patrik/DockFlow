/**
 * Sound cue preference types and stock defaults (UX phase 24,
 * .agents/requirements/ux-phase24.md). Events are the phase-23 toast
 * categories with `info` named `message`, the word the §14 box
 * uses. Defaults reproduce stock behaviour: silence.
 */

export type SoundEvent = 'success' | 'message' | 'warning' | 'error';

export interface SoundPreferences {
  /** Master opt-in; off by default. */
  enabled: boolean;
  /** Slider value 0-100; perceived gain is quadratic, capped low. */
  volume: number;
  success: boolean;
  message: boolean;
  warning: boolean;
  error: boolean;
  /** Phase-23 quiet window, carried so sound honours it too. */
  quietHours: boolean;
  quietHoursStart: number;
  quietHoursEnd: number;
}

export const DEFAULT_SOUND_PREFERENCES: SoundPreferences = {
  enabled: false,
  volume: 50,
  success: true,
  message: true,
  warning: true,
  error: true,
  quietHours: false,
  quietHoursStart: 22,
  quietHoursEnd: 7,
};
