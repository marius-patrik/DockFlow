import { DEFAULT_DISPLAY_PREFS, type DisplayPrefs } from './video-display';
import { normalizePrefsValue } from './video-display-normalize-prefs-value';

export function parseDisplayPrefs(raw: string | null): DisplayPrefs {
  try {
    const parsed = JSON.parse(raw ?? 'null') as Partial<DisplayPrefs> | null;
    if (!parsed) return DEFAULT_DISPLAY_PREFS;
    const perFile: DisplayPrefs['perFile'] = {};
    for (const [key, value] of Object.entries(parsed.perFile ?? {}).slice(0, 200)) {
      perFile[key] = normalizePrefsValue(value);
    }
    return {
      scope: parsed.scope === 'per-file' ? 'per-file' : 'global',
      global: normalizePrefsValue(parsed.global),
      perFile,
    };
  } catch {
    return DEFAULT_DISPLAY_PREFS;
  }
}
