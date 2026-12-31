import {
  OFFLINE_QUALITY_KBPS,
  type OfflineQuality,
  type OfflineTrackLike,
} from '@dockflow/plugin-music/functions/music-offline';

/** Estimated download size: stored bytes for original, bitrate ×
 *  duration for transcodes (falls back to stored bytes, then 0). */
export function estimateOfflineBytes(track: OfflineTrackLike, quality: OfflineQuality): number {
  if (quality === 'original') return Math.max(0, track.sizeBytes ?? 0);
  if (track.durationMs && track.durationMs > 0) {
    return Math.round((OFFLINE_QUALITY_KBPS[quality] * 1000 * (track.durationMs / 1000)) / 8);
  }
  return Math.max(0, track.sizeBytes ?? 0);
}
