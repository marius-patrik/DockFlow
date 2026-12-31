import { defaultVectorPreferences } from './default-vector-preferences';
import { normalizePreferencesStrict } from './normalize-preferences-strict';
import type { VectorPreferences } from './workspace';

export function resetPreferences(prefs: VectorPreferences, sectionId?: string): VectorPreferences {
  const defaults = defaultVectorPreferences();
  if (!sectionId) return defaults;
  const current = normalizePreferencesStrict(prefs);
  if (!(sectionId in defaults)) return current;
  return {
    ...current,
    [sectionId]: (defaults as unknown as Record<string, unknown>)[sectionId],
  } as VectorPreferences;
}
