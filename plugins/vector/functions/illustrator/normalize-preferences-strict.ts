import { defaultVectorPreferences } from './default-vector-preferences';
import { normalizeVectorPreferences } from './normalize-vector-preferences';
import { PREFERENCE_CATALOGUE } from './preferences';
import type { VectorPreferences } from './workspace';

/** Strict normalisation: shape-checked, then catalogue-clamped. */
export function normalizePreferencesStrict(input: unknown): VectorPreferences {
  const prefs = normalizeVectorPreferences(input) as unknown as Record<
    string,
    Record<string, unknown>
  >;
  const defaults = defaultVectorPreferences() as unknown as Record<string, Record<string, unknown>>;
  for (const section of PREFERENCE_CATALOGUE) {
    const sectionPrefs = prefs[section.id];
    const sectionDefaults = defaults[section.id];
    if (!sectionPrefs) continue;
    for (const field of section.fields) {
      const value = sectionPrefs[field.key];
      if (field.kind === 'number' && typeof value === 'number') {
        sectionPrefs[field.key] = Math.min(field.max ?? value, Math.max(field.min ?? value, value));
      } else if (
        field.kind === 'select' &&
        field.options &&
        !field.options.some(([v]) => v === value)
      ) {
        sectionPrefs[field.key] = sectionDefaults?.[field.key];
      } else if (field.kind === 'text' && typeof value === 'string') {
        sectionPrefs[field.key] = value.slice(0, 200);
      }
    }
  }
  return prefs as unknown as VectorPreferences;
}
