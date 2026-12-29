/**
 * Music slice 19: offline & downloads — pure logic shared by the
 * server procedures (`packages/server/src/music-offline.ts`) and the panel's
 * client-cache view. Quality tiers map to server transcodes cached
 * on disk; `original` streams the stored file untouched.
 */

export const OFFLINE_QUALITIES = ['original', 'high', 'normal', 'low'] as const;
export type OfflineQuality = (typeof OFFLINE_QUALITIES)[number];

/** AAC bitrate per transcode tier; original keeps the stored file. */
export const OFFLINE_QUALITY_KBPS: Record<Exclude<OfflineQuality, 'original'>, number> = {
  high: 256,
  normal: 128,
  low: 64,
};

export function isOfflineQuality(value: unknown): value is OfflineQuality {
  return typeof value === 'string' && (OFFLINE_QUALITIES as readonly string[]).includes(value);
}

export interface OfflineTrackLike {
  id: number;
  title: string;
  artist: string;
  album: string;
  albumArtist?: string;
  durationMs: number | null;
  sizeBytes: number | null;
  residency: string;
  format?: string | null;
  trackNo?: number | null;
  favourite?: boolean;
}

/** Estimated download size: stored bytes for original, bitrate ×
 *  duration for transcodes (falls back to stored bytes, then 0). */
export function estimateOfflineBytes(track: OfflineTrackLike, quality: OfflineQuality): number {
  if (quality === 'original') return Math.max(0, track.sizeBytes ?? 0);
  if (track.durationMs && track.durationMs > 0) {
    return Math.round((OFFLINE_QUALITY_KBPS[quality] * 1000 * (track.durationMs / 1000)) / 8);
  }
  return Math.max(0, track.sizeBytes ?? 0);
}

export function offlineStreamUrl(trackId: number, quality: OfflineQuality): string {
  return quality === 'original'
    ? `/api/music/stream/${trackId}`
    : `/api/music/stream/${trackId}?quality=${quality}`;
}

export type OfflineScopeKind = 'album' | 'artist' | 'playlist' | 'favourites' | 'smart';

export interface OfflineCollection {
  kind: OfflineScopeKind;
  /** Album name, artist name, playlist id as string, or '' for favourites. */
  key: string;
  label: string;
  trackIds: number[];
  downloadableIds: number[];
  totalBytes: Record<OfflineQuality, number>;
}

function collectionBytes(tracks: OfflineTrackLike[]): Record<OfflineQuality, number> {
  const totals = { original: 0, high: 0, normal: 0, low: 0 } as Record<OfflineQuality, number>;
  for (const track of tracks) {
    for (const quality of OFFLINE_QUALITIES) {
      totals[quality] += estimateOfflineBytes(track, quality);
    }
  }
  return totals;
}

function makeCollection(
  kind: OfflineScopeKind,
  key: string,
  label: string,
  tracks: OfflineTrackLike[],
): OfflineCollection {
  const downloadable = tracks.filter((track) => track.residency === 'server');
  return {
    kind,
    key,
    label,
    trackIds: tracks.map((track) => track.id),
    downloadableIds: downloadable.map((track) => track.id),
    totalBytes: collectionBytes(downloadable),
  };
}

/** Album / artist / favourites collections from the library, largest
 *  first within each kind; playlists are appended by the caller. */
export function offlineCollections(tracks: OfflineTrackLike[]): OfflineCollection[] {
  const albums = new Map<string, OfflineTrackLike[]>();
  const artists = new Map<string, OfflineTrackLike[]>();
  for (const track of tracks) {
    if (track.album) {
      const list = albums.get(track.album) ?? [];
      list.push(track);
      albums.set(track.album, list);
    }
    const artist = track.albumArtist || track.artist;
    if (artist) {
      const list = artists.get(artist) ?? [];
      list.push(track);
      artists.set(artist, list);
    }
  }
  const bySize = (a: OfflineCollection, b: OfflineCollection) =>
    b.totalBytes.original - a.totalBytes.original || a.label.localeCompare(b.label);
  const collections: OfflineCollection[] = [
    ...[...albums.entries()].map(([album, list]) => makeCollection('album', album, album, list)),
    ...[...artists.entries()].map(([artist, list]) =>
      makeCollection('artist', artist, artist, list),
    ),
  ];
  const favourites = tracks.filter((track) => track.favourite);
  if (favourites.length > 0) {
    collections.push(makeCollection('favourites', '', 'Favourites', favourites));
  }
  return collections.sort((a, b) => a.kind.localeCompare(b.kind) || bySize(a, b));
}

export function playlistCollection(
  playlist: { id: number; name: string; kind: string },
  tracks: OfflineTrackLike[],
): OfflineCollection {
  return makeCollection(
    playlist.kind === 'smart' ? 'smart' : 'playlist',
    String(playlist.id),
    playlist.name,
    tracks,
  );
}

export interface OfflinePlanItem {
  trackId: number;
  title: string;
  artist: string;
  album: string;
  url: string;
  estimatedBytes: number;
}

export interface OfflinePlan {
  items: OfflinePlanItem[];
  skipped: Array<{ trackId: number; title: string; reason: 'not-server-resident' }>;
  totalBytes: number;
}

export function buildOfflinePlan(tracks: OfflineTrackLike[], quality: OfflineQuality): OfflinePlan {
  const items: OfflinePlanItem[] = [];
  const skipped: OfflinePlan['skipped'] = [];
  for (const track of tracks) {
    if (track.residency !== 'server') {
      skipped.push({ trackId: track.id, title: track.title, reason: 'not-server-resident' });
      continue;
    }
    items.push({
      trackId: track.id,
      title: track.title,
      artist: track.artist,
      album: track.album,
      url: offlineStreamUrl(track.id, quality),
      estimatedBytes: estimateOfflineBytes(track, quality),
    });
  }
  return { items, skipped, totalBytes: items.reduce((sum, item) => sum + item.estimatedBytes, 0) };
}

/** navigator.connection snapshot → may we download now? Unknown
 *  connection info counts as unmetered (desktop browsers omit it). */
export function connectionAllowsDownload(
  connection:
    | { saveData?: boolean; effectiveType?: string; type?: string | undefined }
    | null
    | undefined,
  unmeteredOnly: boolean,
): boolean {
  if (!unmeteredOnly) return true;
  if (!connection) return true;
  if (connection.saveData) return false;
  if (connection.type === 'cellular') return false;
  if (connection.effectiveType && ['slow-2g', '2g', '3g'].includes(connection.effectiveType)) {
    return false;
  }
  return true;
}

export interface CachedDownload {
  trackId: number;
  title: string;
  artist: string;
  album: string;
  quality: OfflineQuality;
  bytes: number;
  downloadedAtMs: number;
  /** Collection keys this download belongs to (`album:X`, `playlist:3`…). */
  collections: string[];
}

export function collectionRef(kind: OfflineScopeKind, key: string): string {
  return `${kind}:${key}`;
}

/** Junk-tolerant parse of the client-cache index (localStorage). */
export function normalizeCachedDownloads(value: unknown): CachedDownload[] {
  if (!Array.isArray(value)) return [];
  const seen = new Map<string, CachedDownload>();
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const raw = entry as Record<string, unknown>;
    const trackId = Number(raw.trackId);
    if (!Number.isInteger(trackId) || trackId <= 0) continue;
    if (!isOfflineQuality(raw.quality)) continue;
    seen.set(`${trackId}:${raw.quality}`, {
      trackId,
      title: typeof raw.title === 'string' ? raw.title.slice(0, 300) : '',
      artist: typeof raw.artist === 'string' ? raw.artist.slice(0, 300) : '',
      album: typeof raw.album === 'string' ? raw.album.slice(0, 300) : '',
      quality: raw.quality,
      bytes: Math.max(0, Math.round(Number(raw.bytes) || 0)),
      downloadedAtMs: Math.max(0, Math.round(Number(raw.downloadedAtMs) || 0)),
      collections: Array.isArray(raw.collections)
        ? raw.collections.filter((item): item is string => typeof item === 'string').slice(0, 50)
        : [],
    });
  }
  return [...seen.values()].sort((a, b) => b.downloadedAtMs - a.downloadedAtMs);
}

export interface OfflineStorageSummary {
  totalBytes: number;
  trackCount: number;
  byCollection: Array<{ ref: string; bytes: number; trackCount: number }>;
  byQuality: Record<OfflineQuality, number>;
}

export function summarizeCachedDownloads(downloads: CachedDownload[]): OfflineStorageSummary {
  const byCollection = new Map<string, { bytes: number; trackCount: number }>();
  const byQuality = { original: 0, high: 0, normal: 0, low: 0 } as Record<OfflineQuality, number>;
  let totalBytes = 0;
  for (const download of downloads) {
    totalBytes += download.bytes;
    byQuality[download.quality] += download.bytes;
    for (const ref of download.collections) {
      const entry = byCollection.get(ref) ?? { bytes: 0, trackCount: 0 };
      entry.bytes += download.bytes;
      entry.trackCount += 1;
      byCollection.set(ref, entry);
    }
  }
  return {
    totalBytes,
    trackCount: downloads.length,
    byCollection: [...byCollection.entries()]
      .map(([ref, entry]) => ({ ref, ...entry }))
      .sort((a, b) => b.bytes - a.bytes),
    byQuality,
  };
}

/** Oldest-first eviction plan to fit a byte cap (0/negative = no cap). */
export function planEviction(downloads: CachedDownload[], capBytes: number): CachedDownload[] {
  if (capBytes <= 0) return [];
  let total = downloads.reduce((sum, download) => sum + download.bytes, 0);
  if (total <= capBytes) return [];
  const evict: CachedDownload[] = [];
  for (const download of [...downloads].sort((a, b) => a.downloadedAtMs - b.downloadedAtMs)) {
    if (total <= capBytes) break;
    evict.push(download);
    total -= download.bytes;
  }
  return evict;
}

const UNSAFE_PATH_CHARS = new Set('\\/:*?"<>|');

export function sanitizePathSegment(value: string, fallback: string): string {
  const cleaned = [...value]
    .map((char) => (UNSAFE_PATH_CHARS.has(char) || char.charCodeAt(0) < 32 ? '_' : char))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  const trimmed = cleaned.replace(/^\.+/, '').replace(/\.+$/, '').slice(0, 120).trim();
  return trimmed || fallback;
}

function extensionFor(track: OfflineTrackLike, quality: OfflineQuality): string {
  if (quality !== 'original') return 'm4a';
  const format = (track.format ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return format && format.length <= 5 ? format : 'mp3';
}

/** Portable USB/folder layout: `Artist/Album/01 - Title.ext`, with
 *  numeric suffixes on collisions. */
export function portableExportPaths(
  tracks: OfflineTrackLike[],
  quality: OfflineQuality,
): Array<{ trackId: number; path: string; url: string }> {
  const used = new Set<string>();
  return tracks
    .filter((track) => track.residency === 'server')
    .map((track) => {
      const artist = sanitizePathSegment(track.albumArtist || track.artist, 'Unknown Artist');
      const album = sanitizePathSegment(track.album, 'Unknown Album');
      const prefix = track.trackNo ? `${String(track.trackNo).padStart(2, '0')} - ` : '';
      const base = `${artist}/${album}/${prefix}${sanitizePathSegment(track.title, 'Untitled')}`;
      const ext = extensionFor(track, quality);
      let candidate = `${base}.${ext}`;
      let suffix = 2;
      while (used.has(candidate.toLowerCase())) {
        candidate = `${base} (${suffix}).${ext}`;
        suffix += 1;
      }
      used.add(candidate.toLowerCase());
      return { trackId: track.id, path: candidate, url: offlineStreamUrl(track.id, quality) };
    });
}

export function buildPortablePlaylist(
  name: string,
  entries: Array<{ path: string; title: string; artist: string; durationMs: number | null }>,
): string {
  const lines = ['#EXTM3U', `#PLAYLIST:${name.replace(/[\r\n]/g, ' ')}`];
  for (const entry of entries) {
    const seconds = entry.durationMs ? Math.round(entry.durationMs / 1000) : -1;
    lines.push(`#EXTINF:${seconds},${entry.artist} - ${entry.title}`.replace(/[\r\n]/g, ' '));
    lines.push(entry.path);
  }
  return `${lines.join('\n')}\n`;
}

export function formatOfflineBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / 1024 ** index;
  return `${value >= 100 || index === 0 ? Math.round(value) : value.toFixed(1)} ${units[index]}`;
}
