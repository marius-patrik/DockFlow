import { normalizeVideoPreferences } from './normalize-video-preferences';
import type { VideoPreferenceValues } from './video-preference-catalogue';

/** Extract the video.* preferences from a full settings record. */
export function videoPreferencesFromSettings(
  settings: Record<string, unknown>,
): VideoPreferenceValues {
  return normalizeVideoPreferences(settings);
}
