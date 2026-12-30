import type {
  OfflineQuality,
  OfflineTrackLike,
} from '@dockflow/plugin-music/functions/music-offline';
import { extensionFor } from './music-offline-extension-for';
import { offlineStreamUrl } from './offline-stream-url';
import { sanitizePathSegment } from './sanitize-path-segment';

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
