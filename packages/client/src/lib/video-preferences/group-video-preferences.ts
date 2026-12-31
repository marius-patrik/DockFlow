import {
  VIDEO_PREFERENCE_AREA_LABELS,
  VIDEO_PREFERENCE_AREAS,
  VIDEO_PREFERENCES,
  type VideoPreferenceArea,
  type VideoPreferenceDefinition,
} from './video-preference-catalogue';

export function groupVideoPreferences(
  definitions: VideoPreferenceDefinition[] = VIDEO_PREFERENCES,
): Array<{ area: VideoPreferenceArea; label: string; entries: VideoPreferenceDefinition[] }> {
  return VIDEO_PREFERENCE_AREAS.map((area) => ({
    area,
    label: VIDEO_PREFERENCE_AREA_LABELS[area],
    entries: definitions.filter((entry) => entry.area === area),
  })).filter((group) => group.entries.length > 0);
}
