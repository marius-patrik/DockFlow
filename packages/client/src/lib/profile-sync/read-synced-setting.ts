import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { getSettingsValues } from '@/lib/settings';
import { resolveSyncedValue } from './resolve-synced-value';

/**
 * Read one synced panel-state value: account settings record first
 * (the Postgres-synced copy), account-scoped mirror as fallback and
 * pre-sync migration source. A settings hit refreshes the mirror so
 * mirror-only readers (e.g. Illustrator canvas preferences) see the
 * synced value without opening the owning panel first.
 */
export function readSyncedSetting<T>(
  settingsKey: string,
  mirrorKey: string,
  parse: (value: unknown) => T | null,
): T | null {
  const { value, source } = resolveSyncedValue(
    getSettingsValues()[settingsKey],
    readScopedMirror(mirrorKey),
    parse,
  );
  if (value !== null && source === 'settings') {
    writeScopedMirror(mirrorKey, JSON.stringify(value));
  }
  return value;
}
