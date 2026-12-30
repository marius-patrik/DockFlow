import { appendVersion } from './append-version';
import { loadVersions } from './load-versions';
import { storageKey } from './version-history-store-storage-key';

export function recordVersion(surface: string, id: string, label: string, payload: unknown): void {
  try {
    const next = appendVersion(loadVersions(surface, id), {
      at: new Date().toISOString(),
      label,
      payload,
    });
    localStorage.setItem(storageKey(surface, id), JSON.stringify(next));
  } catch {
    // Quota/private mode: history is best-effort, saving never fails on it.
  }
}
