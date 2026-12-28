import { isSecretSettingKey, type SettingsChange } from './settings-history-types';

/** Parse stored history; junk entries drop, secret keys never resurface. */
export function parseSettingsHistory(raw: string | null): SettingsChange[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is SettingsChange =>
        typeof entry === 'object' &&
        entry !== null &&
        typeof (entry as SettingsChange).key === 'string' &&
        !isSecretSettingKey((entry as SettingsChange).key) &&
        typeof (entry as SettingsChange).at === 'string' &&
        ((entry as SettingsChange).source === 'preferences' ||
          (entry as SettingsChange).source === 'app'),
    );
  } catch {
    return [];
  }
}
