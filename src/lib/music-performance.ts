/**
 * Music slice 25: performance & scale pure engine
 * (docs/plans/music-performance.md). No DOM, no I/O: virtual-list
 * window geometry, a diacritics-folded token search index, a bounded
 * LRU cache, artwork thumbnail sizing, resumable scan planning,
 * next-track preload policy and playback-start budget maths. The
 * panel and the server both consume these so behaviour is identical
 * for humans and MCP agents.
 */
import { foldDiacritics } from './music-accessibility';

export const MUSIC_PERFORMANCE_BUDGETS = {
  /** Perceived library-search budget (server index + cache). */
  searchMs: 100,
  /** Playback start from the local server on LAN. */
  playbackStartMs: 300,
  /** Rows above which track lists virtualise. */
  virtualiseAboveRows: 60,
  /** Server page size cap for library browsing/search. */
  libraryPageMax: 200,
  /** Files imported per scan chunk (client drives, cancel = stop). */
  scanChunkMax: 250,
  /** Disk artwork-thumbnail cache ceiling. */
  artworkCacheMaxBytes: 256 * 1024 * 1024,
  /** In-memory search-result cache ceilings. */
  searchCacheMaxEntries: 128,
  searchCacheMaxBytes: 8 * 1024 * 1024,
  searchCacheTtlMs: 5000,
} as const;

export const ARTWORK_THUMBNAIL_SIZES = [64, 128, 256, 512] as const;
export type ArtworkThumbnailSize = (typeof ARTWORK_THUMBNAIL_SIZES)[number];

/** Smallest thumbnail size covering the rendered pixels (capped). */
export function pickArtworkThumbnailSize(
  cssPx: number,
  devicePixelRatio = 1,
): ArtworkThumbnailSize {
  const needed = Math.max(1, (Number.isFinite(cssPx) ? cssPx : 64) * (devicePixelRatio || 1));
  for (const size of ARTWORK_THUMBNAIL_SIZES) {
    if (size >= needed) return size;
  }
  return 512;
}

export interface VirtualWindow {
  start: number;
  end: number;
  offsetTop: number;
  totalHeight: number;
}

/**
 * Fixed-row-height virtual window. Junk inputs clamp to a valid
 * window; `end` is exclusive and never exceeds `count`.
 */
export function virtualWindow(input: {
  scrollTop: number;
  viewportHeight: number;
  rowHeight: number;
  count: number;
  overscan?: number;
}): VirtualWindow {
  const count = Math.max(0, Math.floor(input.count) || 0);
  const rowHeight = Math.max(1, input.rowHeight || 1);
  const viewportHeight = Math.max(0, input.viewportHeight || 0);
  const overscan = Math.max(0, Math.floor(input.overscan ?? 6) || 0);
  const totalHeight = count * rowHeight;
  const scrollTop = Math.min(Math.max(0, input.scrollTop || 0), Math.max(0, totalHeight));
  const firstVisible = Math.floor(scrollTop / rowHeight);
  const visibleCount = Math.ceil(viewportHeight / rowHeight) + 1;
  const start = Math.max(0, Math.min(count, firstVisible - overscan));
  const end = Math.max(start, Math.min(count, firstVisible + visibleCount + overscan));
  return { start, end, offsetTop: start * rowHeight, totalHeight };
}

/** Scroll offset that brings `index` into the viewport (minimal move). */
export function scrollTopForIndex(input: {
  index: number;
  scrollTop: number;
  viewportHeight: number;
  rowHeight: number;
  count: number;
}): number {
  const rowHeight = Math.max(1, input.rowHeight || 1);
  const index = Math.max(0, Math.min(Math.max(0, input.count - 1), Math.floor(input.index) || 0));
  const top = index * rowHeight;
  const bottom = top + rowHeight;
  if (top < input.scrollTop) return top;
  if (bottom > input.scrollTop + input.viewportHeight) {
    return Math.max(0, bottom - input.viewportHeight);
  }
  return Math.max(0, input.scrollTop || 0);
}

export interface SearchableTrack {
  id: number;
  title: string;
  artist: string;
  album?: string;
  genre?: string;
}

export interface MusicSearchIndex {
  tracks: SearchableTrack[];
  /** token -> track positions, per field weight class. */
  titleTokens: Map<string, number[]>;
  artistTokens: Map<string, number[]>;
  otherTokens: Map<string, number[]>;
  /** Sorted token lists for binary-search prefix ranges. */
  sorted: { title: string[]; artist: string[]; other: string[] };
}

function tokensOf(text: string): string[] {
  return foldDiacritics(text)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function addTokens(map: Map<string, number[]>, text: string, position: number): void {
  for (const token of new Set(tokensOf(text))) {
    const list = map.get(token);
    if (list) list.push(position);
    else map.set(token, [position]);
  }
}

export function buildMusicSearchIndex(tracks: SearchableTrack[]): MusicSearchIndex {
  const index: MusicSearchIndex = {
    tracks,
    titleTokens: new Map(),
    artistTokens: new Map(),
    otherTokens: new Map(),
    sorted: { title: [], artist: [], other: [] },
  };
  tracks.forEach((track, position) => {
    addTokens(index.titleTokens, track.title, position);
    addTokens(index.artistTokens, track.artist, position);
    addTokens(index.otherTokens, `${track.album ?? ''} ${track.genre ?? ''}`, position);
  });
  index.sorted = {
    title: [...index.titleTokens.keys()].sort(),
    artist: [...index.artistTokens.keys()].sort(),
    other: [...index.otherTokens.keys()].sort(),
  };
  return index;
}

function prefixPositions(
  map: Map<string, number[]>,
  sortedTokens: string[],
  term: string,
  into: Set<number>,
): void {
  let lo = 0;
  let hi = sortedTokens.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((sortedTokens[mid] as string) < term) lo = mid + 1;
    else hi = mid;
  }
  for (let at = lo; at < sortedTokens.length; at++) {
    const token = sortedTokens[at] as string;
    if (!token.startsWith(term)) break;
    for (const position of map.get(token) ?? []) into.add(position);
  }
}

/**
 * Every query term must prefix-match some token; title matches rank
 * above artist above album/genre. Empty query returns the first
 * `limit` tracks in library order.
 */
export function searchMusicIndex(
  index: MusicSearchIndex,
  query: string,
  limit = 50,
): SearchableTrack[] {
  const cap = Math.max(0, Math.min(1000, Math.floor(limit) || 0));
  const terms = tokensOf(query);
  if (!terms.length) return index.tracks.slice(0, cap);
  let candidates: Map<number, number> | null = null;
  for (const term of terms) {
    const scored = new Map<number, number>();
    const title = new Set<number>();
    const artist = new Set<number>();
    const other = new Set<number>();
    prefixPositions(index.titleTokens, index.sorted.title, term, title);
    prefixPositions(index.artistTokens, index.sorted.artist, term, artist);
    prefixPositions(index.otherTokens, index.sorted.other, term, other);
    for (const position of other) scored.set(position, 1);
    for (const position of artist) scored.set(position, 2);
    for (const position of title) scored.set(position, 3);
    if (candidates === null) {
      candidates = scored;
    } else {
      for (const [position, score] of candidates) {
        const termScore = scored.get(position);
        if (termScore === undefined) candidates.delete(position);
        else candidates.set(position, score + termScore);
      }
    }
    if (!candidates.size) return [];
  }
  return [...(candidates ?? new Map<number, number>()).entries()]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, cap)
    .map(([position]) => index.tracks[position] as SearchableTrack);
}

/**
 * LRU cache with entry and byte budgets (artwork/queue/search
 * caches). `get` refreshes recency; a value larger than the whole
 * byte budget is refused, never stored.
 */
export class BoundedCache<K, V> {
  private entries = new Map<K, { value: V; bytes: number }>();
  private bytes = 0;
  private evictions = 0;

  constructor(
    private maxEntries: number,
    private maxBytes: number,
    private sizeOf: (value: V) => number = () => 1,
  ) {}

  get(key: K): V | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }

  set(key: K, value: V): boolean {
    const bytes = Math.max(0, this.sizeOf(value) || 0);
    if (bytes > this.maxBytes || this.maxEntries < 1) return false;
    const existing = this.entries.get(key);
    if (existing) {
      this.bytes -= existing.bytes;
      this.entries.delete(key);
    }
    this.entries.set(key, { value, bytes });
    this.bytes += bytes;
    while (this.entries.size > this.maxEntries || this.bytes > this.maxBytes) {
      const oldest = this.entries.keys().next().value as K;
      const evicted = this.entries.get(oldest) as { value: V; bytes: number };
      this.entries.delete(oldest);
      this.bytes -= evicted.bytes;
      this.evictions++;
    }
    return true;
  }

  delete(key: K): boolean {
    const entry = this.entries.get(key);
    if (!entry) return false;
    this.bytes -= entry.bytes;
    return this.entries.delete(key);
  }

  clear(): void {
    this.entries.clear();
    this.bytes = 0;
  }

  stats(): { entries: number; bytes: number; evictions: number } {
    return { entries: this.entries.size, bytes: this.bytes, evictions: this.evictions };
  }
}

export interface ScanPlan {
  total: number;
  completedCount: number;
  remaining: string[];
  batches: string[][];
}

/** Stable-order remaining work for a resumable scan. */
export function planScan(files: string[], completed: Iterable<string>, chunkSize = 250): ScanPlan {
  const done = new Set(completed);
  const unique = [...new Set(files)].sort((a, b) => a.localeCompare(b));
  const remaining = unique.filter((file) => !done.has(file));
  const size = Math.max(1, Math.min(MUSIC_PERFORMANCE_BUDGETS.scanChunkMax, chunkSize || 250));
  const batches: string[][] = [];
  for (let at = 0; at < remaining.length; at += size) {
    batches.push(remaining.slice(at, at + size));
  }
  return {
    total: unique.length,
    completedCount: unique.length - remaining.length,
    remaining,
    batches,
  };
}

export function scanProgress(
  done: number,
  total: number,
  startedAtMs: number,
  nowMs: number,
): { percent: number; etaMs: number | null; done: boolean } {
  const safeTotal = Math.max(0, Math.floor(total) || 0);
  const safeDone = Math.max(0, Math.min(safeTotal, Math.floor(done) || 0));
  const percent = safeTotal === 0 ? 100 : Math.round((safeDone / safeTotal) * 1000) / 10;
  const elapsed = Math.max(0, nowMs - startedAtMs);
  const etaMs =
    safeDone > 0 && safeDone < safeTotal
      ? Math.round((elapsed / safeDone) * (safeTotal - safeDone))
      : null;
  return { percent, etaMs, done: safeDone >= safeTotal };
}

export interface ScanCheckpoint {
  path: string;
  offset: number;
  total: number;
}

/** Junk-tolerant checkpoint parse (localStorage resume state). */
export function parseScanCheckpoint(raw: unknown): ScanCheckpoint | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.path !== 'string' || !value.path) return null;
  const offset = Math.floor(Number(value.offset));
  const total = Math.floor(Number(value.total));
  if (!Number.isFinite(offset) || offset < 0) return null;
  return { path: value.path, offset, total: Number.isFinite(total) && total > 0 ? total : 0 };
}

/**
 * Preload the next track only inside the tail window, and never on
 * save-data or slow links. A healthy buffer already covering the
 * remainder needs no preload.
 */
export function preloadDecision(input: {
  remainingSec: number;
  bufferedSec?: number;
  saveData?: boolean;
  effectiveType?: string;
}): { preload: boolean; reason: string } {
  if (input.saveData) return { preload: false, reason: 'save-data' };
  if (input.effectiveType === 'slow-2g' || input.effectiveType === '2g') {
    return { preload: false, reason: 'slow-link' };
  }
  if (!Number.isFinite(input.remainingSec) || input.remainingSec > 30) {
    return { preload: false, reason: 'too-early' };
  }
  if ((input.bufferedSec ?? 0) >= input.remainingSec && input.remainingSec > 0) {
    return { preload: false, reason: 'already-buffered' };
  }
  return { preload: true, reason: 'tail-window' };
}

export function playbackStartStats(samplesMs: number[]): {
  count: number;
  p50Ms: number | null;
  p95Ms: number | null;
  withinBudget: boolean;
} {
  const samples = samplesMs
    .filter((sample) => Number.isFinite(sample) && sample >= 0)
    .sort((a, b) => a - b);
  if (!samples.length) return { count: 0, p50Ms: null, p95Ms: null, withinBudget: false };
  const at = (quantile: number) =>
    samples[Math.min(samples.length - 1, Math.floor(quantile * samples.length))] as number;
  const p95Ms = at(0.95);
  return {
    count: samples.length,
    p50Ms: at(0.5),
    p95Ms,
    withinBudget: p95Ms <= MUSIC_PERFORMANCE_BUDGETS.playbackStartMs,
  };
}
