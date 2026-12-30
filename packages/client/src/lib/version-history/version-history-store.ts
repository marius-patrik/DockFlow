import { accountMirrorKey } from '@/lib/account-epoch';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { appendVersion } from './append-version';
import { parseVersions } from './parse-versions';
import type { VersionEntry } from './version-history-types';

/**
 * Account-scoped version rings (UX §12): one localStorage entry per
 * surface+id, keyed through the account mirror so a previous
 * account's versions never surface after a switch. Settings keep
 * their own history view; documents, diagrams and profiles share
 * this ring.
 */
function storageKey(surface: string, id: string): string {
  return accountMirrorKey(`dockflow-versions:${surface}:${id}`);
}

export function loadVersions(surface: string, id: string): VersionEntry[] {
  try {
    return parseVersions(localStorage.getItem(storageKey(surface, id)));
  } catch (error) {
    ignoreCaughtError(
      'load version history',
      error,
      'unreadable storage reads as an empty version ring',
    );
    return [];
  }
}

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
