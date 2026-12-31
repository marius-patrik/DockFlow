import { normalizePreferencesStrict } from './normalize-preferences-strict';
import type { VectorPreferences } from './workspace';

export const exportPreferences = (prefs: VectorPreferences): string =>
  JSON.stringify(
    {
      kind: 'dockflow-vector-preferences',
      version: 1,
      preferences: normalizePreferencesStrict(prefs),
    },
    null,
    2,
  );
