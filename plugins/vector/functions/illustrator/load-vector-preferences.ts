import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { defaultVectorPreferences } from './default-vector-preferences';
import { normalizePreferencesStrict } from './normalize-preferences-strict';
import { VECTOR_WORKSPACE_STORAGE_KEY } from './preferences';
import type { VectorPreferences } from './workspace';

/** Live preferences for the canvas panel (defaults when unset/corrupt). */
export function loadVectorPreferences(): VectorPreferences {
  try {
    const raw = readScopedMirror(VECTOR_WORKSPACE_STORAGE_KEY);
    if (!raw) return defaultVectorPreferences();
    const parsed = JSON.parse(raw) as { preferences?: unknown };
    return normalizePreferencesStrict(parsed.preferences);
  } catch {
    return defaultVectorPreferences();
  }
}
