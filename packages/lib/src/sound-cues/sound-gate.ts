import { playSoundCue } from './play-sound-cue';
import { shouldPlaySoundCue } from './should-play-sound-cue';
import { DEFAULT_SOUND_PREFERENCES, type SoundPreferences } from './sound-preferences';

/**
 * Live registry for sound cues (UX phase 24). `applySettings` —
 * the single settings entry point — pushes resolved preferences
 * in; the toast manager in `ui/toast.tsx` calls `announceToast`
 * only for toasts that pass the phase-23 notification gate, so a
 * cue can never announce a suppressed notification. Before
 * settings load, stock defaults apply (silence).
 */
let current: SoundPreferences = DEFAULT_SOUND_PREFERENCES;
let lastPlayedAt: number | null = null;

export function setSoundPreferences(preferences: SoundPreferences): void {
  current = preferences;
}

export function announceToast(type: string | undefined, date: Date = new Date()): void {
  const event = shouldPlaySoundCue(type, current, date, lastPlayedAt);
  if (!event) return;
  lastPlayedAt = date.getTime();
  playSoundCue(event, current.volume);
}
