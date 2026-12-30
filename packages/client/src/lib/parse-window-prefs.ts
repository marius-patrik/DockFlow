import { DEFAULT_WINDOW_PREFS, type WindowPrefs } from './video-display';

export function parseWindowPrefs(raw: string | null): WindowPrefs {
  try {
    return { ...DEFAULT_WINDOW_PREFS, ...(JSON.parse(raw ?? '{}') as object) };
  } catch {
    return DEFAULT_WINDOW_PREFS;
  }
}
