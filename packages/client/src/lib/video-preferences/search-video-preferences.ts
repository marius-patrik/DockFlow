import {
  VIDEO_PREFERENCE_AREA_LABELS,
  VIDEO_PREFERENCES,
  type VideoPreferenceDefinition,
} from './video-preference-catalogue';

/** Advanced-tree search: every knob, diacritics-insensitive. */
export function searchVideoPreferences(query: string): VideoPreferenceDefinition[] {
  const fold = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const needle = fold(query.trim());
  if (!needle) return [...VIDEO_PREFERENCES];
  return VIDEO_PREFERENCES.filter((entry) =>
    fold(
      `${entry.key} ${entry.label} ${entry.description} ${VIDEO_PREFERENCE_AREA_LABELS[entry.area]}`,
    ).includes(needle),
  );
}
