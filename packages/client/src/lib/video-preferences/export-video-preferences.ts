import { diffVideoPreferences } from './diff-video-preferences';
import type { VideoPreferenceValues } from './video-preference-catalogue';
import type { VideoPreferencesExport } from './video-preference-types';

export function exportVideoPreferences(
  values: VideoPreferenceValues,
  now: Date = new Date(),
): VideoPreferencesExport {
  const diff = diffVideoPreferences(values);
  return {
    kind: 'dockflow-video-preferences',
    version: 1,
    exportedAt: now.toISOString(),
    values: Object.fromEntries(diff.map((entry) => [entry.key, entry.value])),
  };
}
