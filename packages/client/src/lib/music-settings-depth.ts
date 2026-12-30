/**
 * Music settings depth (slice 27): library roots, track column
 * defaults, autoplay-similar ranking and scan scheduling. Pure logic;
 * canonical storage is the `music.*` shell settings (per account),
 * server validation/scanning lives in `packages/server/src/music-settings-depth.ts`
 * and the existing `music.scanHostFolder`.
 */

import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { foldDiacritics } from '@/lib/music-accessibility';

function safeParse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch (error) {
    ignoreCaughtError(
      'parse music settings depth json',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return null;
  }
}

// --- Library roots ---------------------------------------------------------

export interface LibraryRoot {
  path: string;
  enabled: boolean;
}

export const MAX_LIBRARY_ROOTS = 16;

const INTERNAL_ROOTS = new Set(['data', '.git', '.postgres-data', 'node_modules']);

/**
 * A library root is a workspace-relative folder on the server host.
 * Absolute/drive/UNC paths, traversal, env files and internal dirs
 * are refused here and again by the shared server workspace guard.
 */
export function validateLibraryRootPath(
  path: string,
): { ok: true; path: string } | { ok: false; reason: string } {
  const raw = path.trim().replace(/\\/g, '/');
  if (!raw) return { ok: false, reason: 'Enter a workspace-relative folder path.' };
  if (raw.includes('\0')) return { ok: false, reason: 'Path contains a NUL byte.' };
  if (raw.startsWith('/') || raw.startsWith('//') || /^[a-zA-Z]:/.test(raw)) {
    return { ok: false, reason: 'Use a path relative to the workspace, not an absolute path.' };
  }
  const segments = raw.split('/').filter((segment) => segment && segment !== '.');
  if (segments.length === 0) return { ok: false, reason: 'Enter a folder inside the workspace.' };
  if (segments.includes('..')) return { ok: false, reason: 'Path must stay inside the workspace.' };
  if (segments.some((segment) => segment.startsWith('.env'))) {
    return { ok: false, reason: 'Environment files are never library roots.' };
  }
  if (INTERNAL_ROOTS.has(segments[0] ?? '')) {
    return { ok: false, reason: 'That folder is internal to Dockflow.' };
  }
  return { ok: true, path: segments.join('/') };
}

export function parseLibraryRoots(value: unknown): LibraryRoot[] {
  const raw = typeof value === 'string' ? safeParse(value) : value;
  if (!Array.isArray(raw)) return [];
  const out: LibraryRoot[] = [];
  for (const entry of raw) {
    const candidate =
      typeof entry === 'string'
        ? { path: entry, enabled: true }
        : entry && typeof entry === 'object'
          ? {
              path: String((entry as { path?: unknown }).path ?? ''),
              enabled: (entry as { enabled?: unknown }).enabled !== false,
            }
          : null;
    if (!candidate) continue;
    const valid = validateLibraryRootPath(candidate.path);
    if (!valid.ok) continue;
    if (out.some((root) => root.path === valid.path)) continue;
    out.push({ path: valid.path, enabled: candidate.enabled });
    if (out.length >= MAX_LIBRARY_ROOTS) break;
  }
  return out;
}

export function addLibraryRoot(
  roots: readonly LibraryRoot[],
  path: string,
): { roots: LibraryRoot[]; error?: string } {
  const valid = validateLibraryRootPath(path);
  if (!valid.ok) return { roots: [...roots], error: valid.reason };
  if (roots.some((root) => root.path === valid.path)) {
    return { roots: [...roots], error: 'That folder is already a library root.' };
  }
  if (roots.length >= MAX_LIBRARY_ROOTS) {
    return { roots: [...roots], error: `At most ${MAX_LIBRARY_ROOTS} library roots.` };
  }
  return { roots: [...roots, { path: valid.path, enabled: true }] };
}

export function removeLibraryRoot(roots: readonly LibraryRoot[], path: string): LibraryRoot[] {
  return roots.filter((root) => root.path !== path);
}

export function toggleLibraryRoot(roots: readonly LibraryRoot[], path: string): LibraryRoot[] {
  return roots.map((root) =>
    root.path === path ? { ...root, enabled: !root.enabled } : { ...root },
  );
}

/** Scheduled scan is due only with enabled roots and a live interval. */
export function scanDue(options: {
  lastScanMs: number | null;
  intervalHours: number;
  nowMs: number;
  enabledRoots: number;
}): boolean {
  if (options.enabledRoots <= 0 || options.intervalHours <= 0) return false;
  if (options.lastScanMs == null) return true;
  return options.nowMs - options.lastScanMs >= options.intervalHours * 3_600_000;
}

// --- Track columns ---------------------------------------------------------

export const MUSIC_TRACK_COLUMNS = [
  'artist',
  'album',
  'duration',
  'residency',
  'format',
  'genre',
  'year',
  'bpm',
  'musicalKey',
  'rating',
] as const;
export type MusicTrackColumn = (typeof MUSIC_TRACK_COLUMNS)[number];

export interface TrackColumn {
  id: MusicTrackColumn;
  visible: boolean;
}

/** Ordered columns; unknown dropped, unseen appended visible (stock line). */
export function parseTrackColumns(value: unknown): TrackColumn[] {
  const raw = typeof value === 'string' ? safeParse(value) : value;
  const out: TrackColumn[] = [];
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      const id =
        typeof entry === 'string'
          ? entry
          : entry && typeof entry === 'object'
            ? String((entry as { id?: unknown }).id ?? '')
            : '';
      if (!(MUSIC_TRACK_COLUMNS as readonly string[]).includes(id)) continue;
      if (out.some((column) => column.id === id)) continue;
      const visible =
        entry && typeof entry === 'object'
          ? (entry as { visible?: unknown }).visible !== false
          : true;
      out.push({ id: id as MusicTrackColumn, visible });
    }
  }
  for (const id of MUSIC_TRACK_COLUMNS) {
    if (!out.some((column) => column.id === id)) out.push({ id, visible: true });
  }
  return out;
}

export function moveTrackColumn(
  columns: readonly TrackColumn[],
  id: MusicTrackColumn,
  delta: -1 | 1,
): TrackColumn[] {
  const out = columns.map((column) => ({ ...column }));
  const index = out.findIndex((column) => column.id === id);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= out.length) return out;
  const [moved] = out.splice(index, 1);
  out.splice(target, 0, moved!);
  return out;
}

export function toggleTrackColumn(
  columns: readonly TrackColumn[],
  id: MusicTrackColumn,
): TrackColumn[] {
  return columns.map((column) =>
    column.id === id ? { ...column, visible: !column.visible } : { ...column },
  );
}

export interface TrackColumnSource {
  artist: string;
  album?: string | null | undefined;
  durationMs?: number | null | undefined;
  residency?: string | null | undefined;
  format?: string | null | undefined;
  genre?: string | null | undefined;
  year?: number | null | undefined;
  bpm?: number | null | undefined;
  musicalKey?: string | null | undefined;
  rating?: number | null | undefined;
}

/** The row secondary line: visible columns in order, empty fields skipped. */
export function trackColumnLine(
  track: TrackColumnSource,
  columns: readonly TrackColumn[],
  formatDuration: (durationMs: number | null | undefined) => string,
): string {
  const parts: string[] = [];
  for (const column of columns) {
    if (!column.visible) continue;
    switch (column.id) {
      case 'artist':
        if (track.artist) parts.push(track.artist);
        break;
      case 'album':
        if (track.album) parts.push(track.album);
        break;
      case 'duration':
        parts.push(formatDuration(track.durationMs));
        break;
      case 'residency':
        if (track.residency) parts.push(track.residency);
        break;
      case 'format':
        if (track.format) parts.push(track.format);
        break;
      case 'genre':
        if (track.genre) parts.push(track.genre);
        break;
      case 'year':
        if (track.year) parts.push(String(track.year));
        break;
      case 'bpm':
        if (track.bpm) parts.push(`${track.bpm} BPM`);
        break;
      case 'musicalKey':
        if (track.musicalKey) parts.push(track.musicalKey);
        break;
      case 'rating':
        if ((track.rating ?? 0) > 0) parts.push(`★ ${track.rating}`);
        break;
    }
  }
  return parts.join(' · ');
}

// --- Autoplay similar ------------------------------------------------------

export interface SimilarTrack {
  id: number;
  title: string;
  artist: string;
  album?: string | null;
  genre?: string | null;
  year?: number | null;
  bpm?: number | null;
  musicalKey?: string | null;
  energy?: number | null;
  valence?: number | null;
  danceability?: number | null;
  favourite?: boolean;
  rating?: number | null;
}

const fold = (value: string): string => foldDiacritics(value).trim();

/** Similarity of one candidate to one seed, with plain reasons. */
export function similarTrackScore(
  seed: SimilarTrack,
  candidate: SimilarTrack,
): { score: number; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];
  if (fold(seed.artist) === fold(candidate.artist) && seed.artist) {
    score += 40;
    reasons.push('same artist');
  }
  if (seed.genre && candidate.genre && fold(seed.genre) === fold(candidate.genre)) {
    score += 25;
    reasons.push('same genre');
  }
  if (seed.year && candidate.year) {
    const decadeGap = Math.abs(Math.floor(seed.year / 10) - Math.floor(candidate.year / 10));
    if (decadeGap === 0) {
      score += 10;
      reasons.push('same decade');
    } else if (decadeGap === 1) score += 4;
  }
  if (seed.bpm && candidate.bpm) {
    const folded = Math.min(
      Math.abs(seed.bpm - candidate.bpm),
      Math.abs(seed.bpm - candidate.bpm * 2),
      Math.abs(seed.bpm * 2 - candidate.bpm),
    );
    const closeness = Math.max(0, 1 - folded / 40);
    score += 15 * closeness;
    if (closeness > 0.8) reasons.push('similar tempo');
  }
  for (const key of ['energy', 'valence', 'danceability'] as const) {
    const a = seed[key];
    const b = candidate[key];
    if (a != null && b != null) score += 8 * (1 - Math.abs(a - b));
  }
  if (seed.musicalKey && candidate.musicalKey && seed.musicalKey === candidate.musicalKey) {
    score += 6;
    reasons.push('same key');
  }
  if (candidate.favourite) score += 3;
  score += Math.min(5, Math.max(0, candidate.rating ?? 0));
  return { score: Math.round(score * 10) / 10, reasons };
}

/**
 * Rank autoplay candidates against the seed tracks (the tail of the
 * queue). Seeds and excluded ids never return; best seed score wins;
 * deterministic title/id tie-break.
 */
export function rankSimilarTracks<T extends SimilarTrack>(
  seeds: readonly SimilarTrack[],
  candidates: readonly T[],
  options: { excludeIds?: readonly number[]; limit?: number } = {},
): Array<{ track: T; score: number; reasons: string[] }> {
  const excluded = new Set([...(options.excludeIds ?? []), ...seeds.map((seed) => seed.id)]);
  const limit = Math.max(1, Math.min(50, options.limit ?? 20));
  const ranked: Array<{ track: T; score: number; reasons: string[] }> = [];
  for (const candidate of candidates) {
    if (excluded.has(candidate.id)) continue;
    let best = { score: 0, reasons: [] as string[] };
    for (const seed of seeds) {
      const scored = similarTrackScore(seed, candidate);
      if (scored.score > best.score) best = scored;
    }
    if (seeds.length === 0) {
      best = {
        score: 1 + (candidate.favourite ? 3 : 0) + Math.min(5, Math.max(0, candidate.rating ?? 0)),
        reasons: ['from your library'],
      };
    }
    if (best.score > 0) ranked.push({ track: candidate, ...best });
  }
  ranked.sort(
    (a, b) =>
      b.score - a.score || a.track.title.localeCompare(b.track.title) || a.track.id - b.track.id,
  );
  return ranked.slice(0, limit);
}

/** Autoplay fires only on automatic queue end with repeat off. */
export function autoplayPlan(options: {
  enabled: boolean;
  repeat: 'off' | 'all' | 'one';
  auto: boolean;
  queueLength: number;
}): boolean {
  return options.enabled && options.auto && options.repeat === 'off' && options.queueLength > 0;
}
