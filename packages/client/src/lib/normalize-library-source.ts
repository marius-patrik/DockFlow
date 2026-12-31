import {
  LIBRARY_SOURCE_KINDS,
  type LibrarySource,
  type LibrarySourceKind,
  type ShareRole,
} from './music-library-sources';
import { clampNumber } from './music-library-sources-clamp-number';
import { text } from './music-library-sources-text';

/** Junk-tolerant source record; credentials are never retained. */
export function normalizeLibrarySource(value: unknown): LibrarySource | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const kind = LIBRARY_SOURCE_KINDS.includes(raw.kind as LibrarySourceKind)
    ? (raw.kind as LibrarySourceKind)
    : null;
  if (!kind) return null;
  const location = text(raw.location, 1024);
  if (location.includes('\0') || location.split('/').includes('..')) return null;
  const sharedWith = Array.isArray(raw.sharedWith)
    ? raw.sharedWith
        .filter((entry): entry is Record<string, unknown> => !!entry && typeof entry === 'object')
        .map((entry) => ({
          accountId: text(entry.accountId, 200),
          role: (['viewer', 'player', 'editor'].includes(entry.role as string)
            ? entry.role
            : 'viewer') as ShareRole,
        }))
        .filter((entry) => entry.accountId)
        .slice(0, 50)
    : [];
  return {
    id: text(raw.id, 200) || `${kind}:${location}`,
    name: text(raw.name, 200) || location || kind,
    kind,
    enabled: raw.enabled !== false,
    location,
    recursive: raw.recursive !== false,
    watch: raw.watch === true,
    scanIntervalHours: clampNumber(raw.scanIntervalHours, 0, 24 * 30, 0),
    quotaMb: raw.quotaMb == null ? null : clampNumber(raw.quotaMb, 1, 10_000_000, 1024),
    ownerId: text(raw.ownerId, 200),
    sharedWith,
    hasCredential: raw.hasCredential === true || typeof raw.password === 'string',
  };
}
