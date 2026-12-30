import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
/**
 * Migration undo (TODO row 69): before installing an update whose
 * notes carry migration notices, snapshot every local settings mirror
 * (`dockflow-settings*`); the installed toast's Undo action restores
 * them verbatim, so a settings migration the user regrets is one
 * click back. Storage injectable for tests.
 */
export interface SnapshotStorage {
  length: number;
  key: (index: number) => string | null;
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export type MigrationSnapshot = Record<string, string>;

const SETTINGS_PREFIX = 'dockflow-settings';

export function captureMigrationSnapshot(
  storage: SnapshotStorage = localStorage,
): MigrationSnapshot {
  const snapshot: MigrationSnapshot = {};
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key?.startsWith(SETTINGS_PREFIX)) continue;
      const value = storage.getItem(key);
      if (value !== null) snapshot[key] = value;
    }
  } catch (error) {
    reportCaughtError('capture migration snapshot', error);
    return {};
  }
  return snapshot;
}
