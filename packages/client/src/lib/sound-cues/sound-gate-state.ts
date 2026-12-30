import { DEFAULT_SOUND_PREFERENCES, type SoundPreferences } from './sound-preferences';

/**
 * Live registry state for sound cues (UX phase 24), shared by
 * `setSoundPreferences` and `announceToast`. `applySettings` — the
 * single settings entry point — pushes resolved preferences in; the
 * toast manager in `ui/toast.tsx` calls `announceToast` only for
 * toasts that pass the phase-23 notification gate, so a cue can
 * never announce a suppressed notification. Before settings load,
 * stock defaults apply (silence).
 */
export interface SoundGateState {
  current: SoundPreferences;
  lastPlayedAt: number | null;
}

export const soundGateState: SoundGateState = {
  current: DEFAULT_SOUND_PREFERENCES,
  lastPlayedAt: null,
};
