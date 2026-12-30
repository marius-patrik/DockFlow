import { normalizeVideoPreferences } from './normalize-video-preferences';
import {
  VIDEO_PREFERENCES,
  type VideoPreferenceValue,
  type VideoPreferenceValues,
} from './video-preference-catalogue';
import type { VideoPreferenceDiffEntry } from './video-preference-types';

export function diffVideoPreferences(values: VideoPreferenceValues): VideoPreferenceDiffEntry[] {
  const normalized = normalizeVideoPreferences(values);
  return VIDEO_PREFERENCES.filter((entry) => normalized[entry.key] !== entry.default).map(
    (entry) => ({
      key: entry.key,
      area: entry.area,
      label: entry.label,
      value: normalized[entry.key] as VideoPreferenceValue,
      default: entry.default,
    }),
  );
}
