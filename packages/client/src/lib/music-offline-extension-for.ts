import type {
  OfflineQuality,
  OfflineTrackLike,
} from '@dockflow/plugin-music/functions/music-offline';

export function extensionFor(track: OfflineTrackLike, quality: OfflineQuality): string {
  if (quality !== 'original') return 'm4a';
  const format = (track.format ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return format && format.length <= 5 ? format : 'mp3';
}
