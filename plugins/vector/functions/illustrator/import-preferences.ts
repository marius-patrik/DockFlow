import { normalizePreferencesStrict } from './normalize-preferences-strict';
import type { VectorPreferences } from './workspace';

export function importPreferences(json: string): VectorPreferences {
  const parsed = JSON.parse(json) as { preferences?: unknown };
  return normalizePreferencesStrict(parsed.preferences ?? parsed);
}
