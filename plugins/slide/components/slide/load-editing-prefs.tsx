import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { DEFAULT_EDITING_PREFS, PREFS_KEY, type SlideEditingPrefs } from './SlideEditingSection';

export function loadEditingPrefs(): SlideEditingPrefs {
  try {
    const raw = readScopedMirror(PREFS_KEY);
    if (raw) return { ...DEFAULT_EDITING_PREFS, ...JSON.parse(raw) };
  } catch {
    /* defaults */
  }
  return DEFAULT_EDITING_PREFS;
}
