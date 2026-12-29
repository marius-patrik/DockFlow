import { clampHour } from '../notification-preferences/is-quiet-hour';
import { DEFAULT_SOUND_PREFERENCES, type SoundPreferences } from './sound-preferences';

/** Clamp a value to a whole volume 0-100; junk becomes `fallback`. */
export function clampVolume(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(100, Math.max(0, Math.round(value)));
}

/**
 * Settings record → typed sound preferences. Anything that is not
 * an explicit boolean/volume/hour falls back to the stock default,
 * so a junk or partial record can never turn sound on by accident.
 */
export function resolveSoundPreferences(values: Record<string, unknown>): SoundPreferences {
  const toggle = (key: string, fallback: boolean): boolean =>
    typeof values[key] === 'boolean' ? values[key] : fallback;
  const stock = DEFAULT_SOUND_PREFERENCES;
  return {
    enabled: toggle('general.soundEnabled', stock.enabled),
    volume: clampVolume(values['general.soundVolume'], stock.volume),
    success: toggle('general.soundSuccess', stock.success),
    message: toggle('general.soundMessage', stock.message),
    warning: toggle('general.soundWarning', stock.warning),
    error: toggle('general.soundError', stock.error),
    quietHours: toggle('general.quietHours', stock.quietHours),
    quietHoursStart: clampHour(values['general.quietHoursStart'], stock.quietHoursStart),
    quietHoursEnd: clampHour(values['general.quietHoursEnd'], stock.quietHoursEnd),
  };
}
