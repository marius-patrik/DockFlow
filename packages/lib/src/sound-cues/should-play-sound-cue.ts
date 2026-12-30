import { isQuietHour } from '../notification-preferences/is-quiet-hour';
import { soundEventForType } from './sound-event-for-type';
import type { SoundEvent, SoundPreferences } from './sound-preferences';

/** Bursts closer than this coalesce into one cue. */
export const CUE_COALESCE_MS = 150;

/**
 * The one decision every cue passes through. Master off, the event
 * toggled off, volume 0, a loading toast, or quiet hours (every
 * category — a warning may break through visually, it does not
 * make noise at 3am) all stay silent. A burst of toasts coalesces
 * to one cue, except error, which always sounds so a failure is
 * never swallowed by a success chirp just before it.
 */
export function shouldPlaySoundCue(
  type: string | undefined,
  preferences: SoundPreferences,
  date: Date,
  lastPlayedAt: number | null,
): SoundEvent | null {
  if (!preferences.enabled || preferences.volume <= 0) return null;
  const event = soundEventForType(type);
  if (!event || !preferences[event]) return null;
  if (
    preferences.quietHours &&
    isQuietHour(date.getHours(), preferences.quietHoursStart, preferences.quietHoursEnd)
  ) {
    return null;
  }
  if (
    event !== 'error' &&
    lastPlayedAt !== null &&
    date.getTime() - lastPlayedAt < CUE_COALESCE_MS
  ) {
    return null;
  }
  return event;
}
