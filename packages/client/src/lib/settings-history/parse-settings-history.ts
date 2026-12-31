import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { isInternalSettingKey } from './is-internal-setting-key';
import { isSecretSettingKey } from './is-secret-setting-key';
import type { SettingsChange, SettingsLayer } from './settings-history-types';

const LAYERS: readonly SettingsLayer[] = ['default', 'profile', 'user'];

/** Parse stored history; junk entries drop, secret keys never resurface. */
export function parseSettingsHistory(raw: string | null): SettingsChange[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((entry) => {
        if (typeof entry !== 'object' || entry === null) return entry;
        const layer = (entry as SettingsChange).layer;
        if (layer === undefined || LAYERS.includes(layer)) return entry;
        const { layer: _dropped, ...rest } = entry as SettingsChange;
        return rest;
      })
      .filter(
        (entry): entry is SettingsChange =>
          typeof entry === 'object' &&
          entry !== null &&
          typeof (entry as SettingsChange).key === 'string' &&
          !isSecretSettingKey((entry as SettingsChange).key) &&
          !isInternalSettingKey((entry as SettingsChange).key) &&
          typeof (entry as SettingsChange).at === 'string' &&
          ((entry as SettingsChange).source === 'preferences' ||
            (entry as SettingsChange).source === 'app'),
      );
  } catch (error) {
    ignoreCaughtError(
      'parse settings history',
      error,
      'junk persisted history reads as an empty list',
    );
    return [];
  }
}
