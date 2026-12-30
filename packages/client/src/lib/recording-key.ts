import { foldLibraryText } from './fold-library-text';
import type { ResidencyTrackLike } from './music-residency';

const foldKeyPart = (value: string | undefined) =>
  foldLibraryText(value ?? '').replace(/\s+/g, ' ');

/**
 * Identity of one recording across catalogue rows: ISRC first, then the
 * content hash of the server bytes, then folded title/artist/album with
 * the duration rounded to the second. Rows with neither identifier nor
 * title+artist stay singletons — never merged on a guess.
 */
export function recordingKey(track: ResidencyTrackLike): string {
  const isrc = (track.isrc ?? '').replace(/[^a-z0-9]/gi, '').toUpperCase();
  if (isrc) return `isrc:${isrc}`;
  if (track.blobSha) return `blob:${track.blobSha}`;
  const title = foldKeyPart(track.title);
  const artist = foldKeyPart(track.artist);
  if (!title || !artist) return `track:${track.id}`;
  const seconds =
    track.durationMs && track.durationMs > 0 ? Math.round(track.durationMs / 1000) : 'nodur';
  return `meta:${title}|${artist}|${foldKeyPart(track.album)}|${seconds}`;
}
