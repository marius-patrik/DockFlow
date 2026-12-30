import { stripCredentials } from './strip-credentials';

/** Validate a library import payload; returns sanitised rows or throws
 * with a named reason. Unknown fields are dropped, caps enforced and
 * stream credentials stripped from every imported path. */
export function parseLibraryImport(payload: unknown): {
  items: Array<{
    path: string;
    title: string;
    kind: string;
    year: number | null;
    season: number | null;
    episode: number | null;
    durationSec: number | null;
    watched: boolean;
    favourite: boolean;
    rating: number;
    playCount: number;
    positionSec: number;
  }>;
  playlists: Array<{ name: string; paths: string[] }>;
  bookmarks: Array<{ path: string; positionSec: number; name: string }>;
} {
  if (typeof payload !== 'object' || payload === null)
    throw new Error('Library import must be a JSON object');
  const root = payload as Record<string, unknown>;
  if (root.version !== 1) throw new Error('Unsupported library export version');
  const rawItems = Array.isArray(root.items) ? root.items.slice(0, 10_000) : [];
  const items = rawItems.flatMap((raw) => {
    if (typeof raw !== 'object' || raw === null) return [];
    const row = raw as Record<string, unknown>;
    if (typeof row.path !== 'string' || !row.path) return [];
    const path = stripCredentials(row.path.slice(0, 1024));
    const num = (value: unknown): number | null =>
      typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : null;
    return [
      {
        path,
        title: typeof row.title === 'string' && row.title ? row.title.slice(0, 512) : path,
        kind: typeof row.kind === 'string' ? row.kind.slice(0, 32) : 'other',
        year: num(row.year),
        season: num(row.season),
        episode: num(row.episode),
        durationSec: num(row.durationSec),
        watched: row.watched === true,
        favourite: row.favourite === true,
        rating: Math.min(5, Math.max(0, num(row.rating) ?? 0)),
        playCount: Math.max(0, num(row.playCount) ?? 0),
        positionSec: Math.max(0, num(row.positionSec) ?? 0),
      },
    ];
  });
  const rawPlaylists = Array.isArray(root.playlists) ? root.playlists.slice(0, 500) : [];
  const playlists = rawPlaylists.flatMap((raw) => {
    if (typeof raw !== 'object' || raw === null) return [];
    const row = raw as Record<string, unknown>;
    if (typeof row.name !== 'string' || !row.name) return [];
    const paths = Array.isArray(row.paths)
      ? [
          ...new Set(
            row.paths
              .filter((p): p is string => typeof p === 'string')
              .slice(0, 10_000)
              .map((p) => stripCredentials(p)),
          ),
        ]
      : [];
    return [{ name: row.name.slice(0, 256), paths }];
  });
  const rawBookmarks = Array.isArray(root.bookmarks) ? root.bookmarks.slice(0, 10_000) : [];
  const bookmarks = rawBookmarks.flatMap((raw) => {
    if (typeof raw !== 'object' || raw === null) return [];
    const row = raw as Record<string, unknown>;
    if (typeof row.path !== 'string' || typeof row.positionSec !== 'number') return [];
    return [
      {
        path: stripCredentials(row.path.slice(0, 1024)),
        positionSec: Math.max(0, Math.round(row.positionSec)),
        name: typeof row.name === 'string' ? row.name.slice(0, 256) : '',
      },
    ];
  });
  return { items, playlists, bookmarks };
}
