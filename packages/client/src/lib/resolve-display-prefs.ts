import type { DisplayPrefs, DisplayPrefsValue } from './video-display';

export function resolveDisplayPrefs(prefs: DisplayPrefs, path: string): DisplayPrefsValue {
  if (prefs.scope === 'per-file' && path && prefs.perFile[path])
    return prefs.perFile[path] ?? prefs.global;
  return prefs.global;
}
