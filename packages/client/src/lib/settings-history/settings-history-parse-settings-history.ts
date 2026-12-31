import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { SETTINGS_HISTORY_LIMIT, type SettingsHistoryEntry } from './settings-history';

export function parseSettingsHistory(raw: string | null): SettingsHistoryEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (entry): entry is SettingsHistoryEntry =>
          typeof entry === 'object' &&
          entry !== null &&
          typeof (entry as SettingsHistoryEntry).key === 'string' &&
          typeof (entry as SettingsHistoryEntry).at === 'string' &&
          ['user', 'profile', 'import'].includes((entry as SettingsHistoryEntry).layer),
      )
      .slice(0, SETTINGS_HISTORY_LIMIT);
  } catch (error) {
    ignoreCaughtError(
      'parse settings history',
      error,
      'junk persisted history reads as an empty list',
    );
    return [];
  }
}
