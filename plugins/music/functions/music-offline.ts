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
export interface OfflineStorageSummary {
  totalBytes: number;
  trackCount: number;
  byCollection: Array<{ ref: string; bytes: number; trackCount: number }>;
  byQuality: Record<OfflineQuality, number>;
}
export const UNSAFE_PATH_CHARS = new Set('\\/:*?"<>|');
export { collectionRef } from '../../../packages/client/src/lib/collection-ref';
export { connectionAllowsDownload } from '../../../packages/client/src/lib/connection-allows-download';
export { formatOfflineBytes } from '../../../packages/client/src/lib/format-offline-bytes';
export { normalizeCachedDownloads } from '../../../packages/client/src/lib/normalize-cached-downloads';
export { offlineStreamUrl } from '../../../packages/client/src/lib/offline-stream-url';
export { planEviction } from '../../../packages/client/src/lib/plan-eviction';
export { summarizeCachedDownloads } from '../../../packages/client/src/lib/summarize-cached-downloads';

// Restored from origin/dev (packages/client/src/lib/music-offline.ts):
// the strangler copy kept types/constants but dropped these bodies,
// which music components import from this module.

export function isOfflineQuality(value: unknown): value is OfflineQuality {
  return typeof value === 'string' && (OFFLINE_QUALITIES as readonly string[]).includes(value);
}
