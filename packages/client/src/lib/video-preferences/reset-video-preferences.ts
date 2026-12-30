import { normalizeVideoPreferences } from './normalize-video-preferences';
import {
  VIDEO_PREFERENCES,
  type VideoPreferenceArea,
  type VideoPreferenceValues,
} from './video-preference-catalogue';

/** Reset one area (or all) back to stock, keeping the rest. */
export function resetVideoPreferences(
  values: VideoPreferenceValues,
  area: VideoPreferenceArea | 'all',
): VideoPreferenceValues {
  const normalized = normalizeVideoPreferences(values);
  for (const entry of VIDEO_PREFERENCES) {
    if (area === 'all' || entry.area === area) normalized[entry.key] = entry.default;
  }
  return normalized;
}
