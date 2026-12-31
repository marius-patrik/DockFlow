import { defaultVectorPreferences } from './default-vector-preferences';
import { normalizePreferencesStrict } from './normalize-preferences-strict';
import { PREFERENCE_CATALOGUE, type PreferenceChange } from './preferences';
import type { VectorPreferences } from './workspace';

/** Fields differing from defaults, in catalogue order. */
export function preferenceDiff(prefs: VectorPreferences): PreferenceChange[] {
  const current = normalizePreferencesStrict(prefs) as unknown as Record<
    string,
    Record<string, unknown>
  >;
  const defaults = defaultVectorPreferences() as unknown as Record<string, Record<string, unknown>>;
  const changes: PreferenceChange[] = [];
  for (const section of PREFERENCE_CATALOGUE) {
    for (const field of section.fields) {
      const value = current[section.id]?.[field.key];
      const defaultValue = defaults[section.id]?.[field.key];
      if (value !== defaultValue) {
        changes.push({
          section: section.id,
          key: field.key,
          label: field.label,
          value,
          defaultValue,
        });
      }
    }
  }
  return changes;
}
