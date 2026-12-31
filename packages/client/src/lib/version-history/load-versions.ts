import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { parseVersions } from './parse-versions';
import { storageKey } from './version-history-store-storage-key';
import type { VersionEntry } from './version-history-types';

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
