import type { DisplayPrefs, DisplayPrefsValue } from './video-display';

export function storeDisplayPrefs(
  prefs: DisplayPrefs,
  path: string,
  value: DisplayPrefsValue,
): DisplayPrefs {
  if (prefs.scope === 'per-file' && path) {
    return { ...prefs, perFile: { ...prefs.perFile, [path]: value } };
  }
  return { ...prefs, global: value };
}
