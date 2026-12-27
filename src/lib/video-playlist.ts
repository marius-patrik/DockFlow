/** Pure playlist/queue/chapter/bookmark helpers (Video slice 13,
 * parity §11 + §14). Server + client share these; the server owns
 * persistence (playlists/bookmarks in Postgres), the client owns the
 * live play queue, both run the same ordering rules. */

export interface PlaylistRow {
  /** Library item id, or a queue-local id for ad-hoc entries. */
  id: number;
  target: string;
  title: string;
  durationSec: number | null;
  artist: string | null;
  album: string | null;
  track: number | null;
  rating: number;
  watched: boolean;
  missing: boolean;
  kind: string;
}

export const PLAYLIST_SORT_KEYS = [
  'title',
  'duration',
  'artist',
  'album',
  'track',
  'rating',
  'kind',
] as const;
export type PlaylistSortKey = (typeof PLAYLIST_SORT_KEYS)[number];

function fold(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function compareText(a: string | null, b: string | null): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1; // unknowns last in either direction base order
  if (b === null) return -1;
  return fold(a).localeCompare(fold(b));
}

function compareNumber(a: number | null, b: number | null): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a - b;
}

/** Stable sort by a table column; nulls stay last, ties keep order. */
export function sortPlaylistRows(
  rows: PlaylistRow[],
  key: PlaylistSortKey,
  direction: 'asc' | 'desc' = 'asc',
): PlaylistRow[] {
  const sign = direction === 'desc' ? -1 : 1;
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      let cmp = 0;
      if (key === 'title') cmp = compareText(a.row.title, b.row.title);
      else if (key === 'artist') cmp = compareText(a.row.artist, b.row.artist);
      else if (key === 'album') cmp = compareText(a.row.album, b.row.album);
      else if (key === 'kind') cmp = compareText(a.row.kind, b.row.kind);
      else if (key === 'duration') cmp = compareNumber(a.row.durationSec, b.row.durationSec);
      else if (key === 'track') cmp = compareNumber(a.row.track, b.row.track);
      else cmp = a.row.rating - b.row.rating;
      // Null-last must not flip with direction.
      const nullish =
        (key === 'duration' && (a.row.durationSec === null || b.row.durationSec === null)) ||
        (key === 'track' && (a.row.track === null || b.row.track === null)) ||
        ((key === 'artist' || key === 'album') &&
          ((key === 'artist' ? a.row.artist : a.row.album) === null ||
            (key === 'artist' ? b.row.artist : b.row.album) === null));
      return (nullish ? cmp : cmp * sign) || a.index - b.index;
    })
    .map((entry) => entry.row);
}

/** Diacritics-insensitive filter across title/artist/album/target. */
export function filterPlaylistRows(rows: PlaylistRow[], query: string): PlaylistRow[] {
  const needle = fold(query.trim());
  if (!needle) return rows;
  return rows.filter((row) =>
    fold(`${row.title} ${row.artist ?? ''} ${row.album ?? ''} ${row.target}`).includes(needle),
  );
}

/** Drag-reorder: move the entry at `from` to position `to` (clamped). */
export function movePlaylistItem<T>(items: T[], from: number, to: number): T[] {
  if (from < 0 || from >= items.length) return [...items];
  const next = [...items];
  const [moved] = next.splice(from, 1);
  if (moved === undefined) return next;
  next.splice(Math.max(0, Math.min(to, next.length)), 0, moved);
  return next;
}

/** Deterministic seeded shuffle (mulberry32) so a materialised shuffle
 * order is reproducible and testable; the playing entry can stay put. */
export function shufflePlaylistOrder<T>(
  items: T[],
  seed: number,
  keepIndex: number | null = null,
): T[] {
  let state = seed >>> 0 || 1;
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const kept =
    keepIndex !== null && keepIndex >= 0 && keepIndex < items.length ? items[keepIndex] : undefined;
  const rest = items.filter((_, index) => index !== keepIndex);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const a = rest[i];
    const b = rest[j];
    if (a !== undefined && b !== undefined) {
      rest[i] = b;
      rest[j] = a;
    }
  }
  return kept === undefined ? rest : [kept, ...rest];
}

/** Remove duplicate targets (keep first) and report how many went. */
export function dedupePlaylistRows(rows: PlaylistRow[]): {
  rows: PlaylistRow[];
  removed: number;
} {
  const seen = new Set<string>();
  const kept = rows.filter((row) => {
    if (seen.has(row.target)) return false;
    seen.add(row.target);
    return true;
  });
  return { rows: kept, removed: rows.length - kept.length };
}

/** Dead-entry scan result: split rows into alive and missing. */
export function scanDeadEntries(rows: PlaylistRow[]): {
  alive: PlaylistRow[];
  dead: PlaylistRow[];
} {
  return {
    alive: rows.filter((row) => !row.missing),
    dead: rows.filter((row) => row.missing),
  };
}

export function playlistTotals(
  rows: PlaylistRow[],
  currentIndex: number,
  positionSec: number,
): { totalSec: number; remainingSec: number; unknownDurations: number } {
  const totalSec = rows.reduce((sum, row) => sum + (row.durationSec ?? 0), 0);
  const before = rows
    .slice(0, Math.max(0, currentIndex))
    .reduce((sum, row) => sum + (row.durationSec ?? 0), 0);
  const current = rows[currentIndex]?.durationSec ?? 0;
  const elapsed = before + Math.min(positionSec, current || positionSec);
  return {
    totalSec,
    remainingSec: Math.max(0, totalSec - elapsed),
    unknownDurations: rows.filter((row) => row.durationSec === null).length,
  };
}

export type RepeatMode = 'off' | 'one' | 'all';

/** Next queue index honouring repeat, shuffle order and the
 * skip-watched option. `order` is the materialised play order (queue
 * indices); sequential when omitted. Returns null at the end. */
export function nextPlayIndex(input: {
  length: number;
  current: number;
  repeat: RepeatMode;
  order?: number[] | undefined;
  watched?: boolean[] | undefined;
  skipWatched?: boolean | undefined;
}): number | null {
  const { length, current, repeat } = input;
  if (length === 0) return null;
  if (repeat === 'one') return current >= 0 && current < length ? current : 0;
  const order =
    input.order && input.order.length === length
      ? input.order
      : Array.from({ length }, (_, i) => i);
  const pos = order.indexOf(current);
  const steps = repeat === 'all' ? length : length - pos - 1;
  for (let step = 1; step <= steps; step++) {
    const candidate = order[(pos + step) % length];
    if (candidate === undefined) continue;
    if (input.skipWatched && input.watched?.[candidate]) continue;
    return candidate;
  }
  return null;
}

/** Insert items to play next (right after the current entry),
 * distinct from appending to the queue end. Duplicates of queued
 * targets are allowed here — play-next means play it again next. */
export function insertPlayNext<T>(queue: T[], currentIndex: number, items: T[]): T[] {
  const at = Math.max(0, Math.min(currentIndex + 1, queue.length));
  return [...queue.slice(0, at), ...items, ...queue.slice(at)];
}

/** Virtualised table window for very large playlists. */
export function virtualWindow(input: {
  total: number;
  scrollTop: number;
  rowHeight: number;
  viewportHeight: number;
  overscan?: number;
}): { start: number; end: number; offsetTop: number; totalHeight: number } {
  const rowHeight = Math.max(1, input.rowHeight);
  const overscan = input.overscan ?? 8;
  const start = Math.max(0, Math.floor(input.scrollTop / rowHeight) - overscan);
  const visible = Math.ceil(input.viewportHeight / rowHeight) + overscan * 2;
  const end = Math.min(input.total, start + visible);
  return { start, end, offsetTop: start * rowHeight, totalHeight: input.total * rowHeight };
}

export interface ChapterLike {
  startSec: number;
  endSec: number;
  title: string | null;
}

export function chapterIndexAt(chapters: ChapterLike[], positionSec: number): number {
  let index = -1;
  for (let i = 0; i < chapters.length; i++) {
    if (positionSec >= (chapters[i]?.startSec ?? Number.POSITIVE_INFINITY)) index = i;
    else break;
  }
  return index;
}

/** Chapter next/previous target time. Previous restarts the current
 * chapter when more than 3s in (VLC behaviour), else goes back one. */
export function chapterStepTarget(
  chapters: ChapterLike[],
  positionSec: number,
  direction: 1 | -1,
): number | null {
  if (chapters.length === 0) return null;
  const current = chapterIndexAt(chapters, positionSec);
  if (direction === 1) {
    const next = chapters[current + 1];
    return next ? next.startSec : null;
  }
  const chapter = chapters[current];
  if (chapter && positionSec - chapter.startSec > 3) return chapter.startSec;
  const prev = chapters[current - 1];
  return prev ? prev.startSec : 0;
}

/** Timeline marker positions (percent) + hover labels for chapters. */
export function chapterMarkers(
  chapters: ChapterLike[],
  durationSec: number,
): Array<{ percent: number; label: string; startSec: number }> {
  if (durationSec <= 0) return [];
  return chapters
    .filter((chapter) => chapter.startSec > 0 && chapter.startSec < durationSec)
    .map((chapter, index) => ({
      percent: (chapter.startSec / durationSec) * 100,
      label: chapter.title?.trim() || `Chapter ${index + 2}`,
      startSec: chapter.startSec,
    }));
}

export interface BookmarkLike {
  path: string;
  positionSec: number;
  name: string;
}

/** Bookmarks export/import as portable JSON (per account sync is the
 * Postgres table; this is the file interchange). */
export function serializeBookmarks(bookmarks: BookmarkLike[]): string {
  return `${JSON.stringify({ format: 'dockflow-video-bookmarks', version: 1, bookmarks }, null, 2)}\n`;
}

export function parseBookmarks(text: string): BookmarkLike[] {
  const parsed = JSON.parse(text) as { bookmarks?: unknown };
  const list = Array.isArray(parsed) ? parsed : parsed.bookmarks;
  if (!Array.isArray(list)) throw new Error('Not a Dockflow bookmarks file');
  const out: BookmarkLike[] = [];
  for (const entry of list.slice(0, 5000)) {
    const record = entry as Record<string, unknown>;
    const path = typeof record.path === 'string' ? record.path.trim() : '';
    const positionSec = Number(record.positionSec);
    if (!path || !Number.isFinite(positionSec) || positionSec < 0) continue;
    out.push({
      path,
      positionSec: Math.round(positionSec),
      name: typeof record.name === 'string' ? record.name.slice(0, 256) : '',
    });
  }
  return out;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** XSPF export (the import side already parses XSPF). */
export function serializeXspf(name: string, rows: PlaylistRow[]): string {
  const tracks = rows
    .map((row) => {
      const parts = [
        `      <location>${escapeXml(row.target)}</location>`,
        `      <title>${escapeXml(row.title)}</title>`,
      ];
      if (row.artist) parts.push(`      <creator>${escapeXml(row.artist)}</creator>`);
      if (row.album) parts.push(`      <album>${escapeXml(row.album)}</album>`);
      if (row.track !== null) parts.push(`      <trackNum>${row.track}</trackNum>`);
      if (row.durationSec !== null)
        parts.push(`      <duration>${Math.round(row.durationSec * 1000)}</duration>`);
      return `    <track>\n${parts.join('\n')}\n    </track>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<playlist version="1" xmlns="http://xspf.org/ns/0/">\n  <title>${escapeXml(name)}</title>\n  <trackList>\n${tracks}\n  </trackList>\n</playlist>\n`;
}

/** Normalise a playlist-item metadata edit (title/rating/tags). */
export function normalizeItemMetadataPatch(input: {
  title?: string | undefined;
  rating?: number | undefined;
  artist?: string | undefined;
  album?: string | undefined;
  track?: number | null | undefined;
}): {
  title?: string;
  rating?: number;
  artist?: string;
  album?: string;
  track?: number | null;
} {
  const patch: ReturnType<typeof normalizeItemMetadataPatch> = {};
  if (input.title !== undefined) {
    const title = input.title.trim().slice(0, 512);
    if (!title) throw new Error('Title must not be empty');
    patch.title = title;
  }
  if (input.rating !== undefined)
    patch.rating = Math.max(0, Math.min(5, Math.round(input.rating) || 0));
  if (input.artist !== undefined) patch.artist = input.artist.trim().slice(0, 256);
  if (input.album !== undefined) patch.album = input.album.trim().slice(0, 256);
  if (input.track !== undefined)
    patch.track =
      input.track === null ? null : Math.max(1, Math.min(9999, Math.round(input.track) || 1));
  return patch;
}
