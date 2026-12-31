import type { ClientTrackName } from './music-residency-depth';

/**
 * Metadata from a relative path alone (bytes stay on the device):
 * `Artist/Album/01 - Title.flac`, `Artist - Title.mp3`, bare title.
 */
export function parseClientTrackName(relPath: string): ClientTrackName {
  const segments = relPath.split('/').filter(Boolean);
  const file = segments[segments.length - 1] ?? relPath;
  const format = (file.split('.').pop() ?? '').toLowerCase();
  let stem = file.replace(/\.[^.]+$/, '').trim();
  let trackNo: number | null = null;
  const numbered = stem.match(/^(\d{1,3})[\s._-]+(.+)$/);
  if (numbered) {
    trackNo = Number(numbered[1]);
    stem = (numbered[2] ?? stem).trim();
  }
  let artist = segments.length >= 3 ? (segments[segments.length - 3] ?? '') : '';
  const album = segments.length >= 2 ? (segments[segments.length - 2] ?? '') : '';
  let title = stem;
  const dashed = stem.match(/^(.+?)\s+-\s+(.+)$/);
  if (dashed && !artist) {
    artist = (dashed[1] ?? '').trim();
    title = (dashed[2] ?? stem).trim();
  }
  return { title: title || stem || file, artist, album, trackNo, format };
}
