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

export function restoreMigrationSnapshot(
  snapshot: MigrationSnapshot,
  storage: SnapshotStorage = localStorage,
): number {
  let restored = 0;
  for (const [key, value] of Object.entries(snapshot)) {
    try {
      storage.setItem(key, value);
      restored++;
    } catch {
      // Storage blocked for this key; keep restoring the rest.
    }
  }
  return restored;
}
