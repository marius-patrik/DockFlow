import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { MAX_VERSIONS, type VersionEntry } from './version-history-types';

/** Defensive parse of a stored version ring; junk entries drop. */
export function parseVersions(raw: string | null): VersionEntry[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (entry): entry is VersionEntry =>
          Boolean(entry) &&
          typeof entry === 'object' &&
          typeof (entry as VersionEntry).at === 'string' &&
          typeof (entry as VersionEntry).label === 'string' &&
          'payload' in (entry as VersionEntry),
      )
      .slice(0, MAX_VERSIONS);
  } catch (error) {
    ignoreCaughtError(
      'parse version history',
      error,
      'junk persisted versions read as an empty ring',
    );
    return [];
  }
}
