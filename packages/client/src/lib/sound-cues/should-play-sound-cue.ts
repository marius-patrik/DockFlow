import { isQuietHour } from '../notification-preferences/is-quiet-hour';
import { notificationCategory } from '../notification-preferences/notification-category';
import type { SoundEvent, SoundPreferences } from './sound-preferences';

/** Bursts closer than this coalesce into one cue. */
export const CUE_COALESCE_MS = 150;

/** Toast type → sound event; `loading` is progress, never a cue. */
export function soundEventForType(type: string | undefined): SoundEvent | null {
  if (type === 'loading') return null;
  const category = notificationCategory(type);
  return category === 'info' ? 'message' : category;
}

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

/**
 * Slider 0-100 → WebAudio gain. Quadratic so the low end is fine
 * grained, capped at 0.15 so even full volume is a cue, not an
 * alarm.
 */
export function cueGain(volume: number): number {
  const clamped = Math.min(100, Math.max(0, volume));
  return (clamped / 100) ** 2 * 0.15;
}
