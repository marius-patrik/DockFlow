import { normalizeValue } from './normalize-value';
import { VIDEO_PREFERENCES, type VideoPreferenceValues } from './video-preference-catalogue';

/** Junk-tolerant: unknown keys dropped, values clamped/validated. */
export function normalizeVideoPreferences(raw: unknown): VideoPreferenceValues {
  const source =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const values: VideoPreferenceValues = {};
  for (const definition of VIDEO_PREFERENCES) {
    // Accept both canonical `video.x` and bare `x` (import files).
    const candidate = source[definition.key] ?? source[definition.key.slice('video.'.length)];
    values[definition.key] = normalizeValue(definition, candidate);
  }
  return values;
}
