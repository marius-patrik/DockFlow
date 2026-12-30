import { VIDEO_PREFERENCES, type VideoPreferenceValues } from './video-preference-catalogue';

export function defaultVideoPreferences(): VideoPreferenceValues {
  return Object.fromEntries(VIDEO_PREFERENCES.map((entry) => [entry.key, entry.default]));
}
