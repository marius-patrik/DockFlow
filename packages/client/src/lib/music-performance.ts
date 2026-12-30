/**
 * Music slice 25: performance & scale pure engine
 * (.agents/notes/requirements/music-performance.md). No DOM, no I/O: virtual-list
 * window geometry, a diacritics-folded token search index, a bounded
 * LRU cache, artwork thumbnail sizing, resumable scan planning,
 * next-track preload policy and playback-start budget maths. The
 * panel and the server both consume these so behaviour is identical
 * for humans and MCP agents.
 */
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
export interface ScanCheckpoint {
  path: string;
  offset: number;
  total: number;
}
