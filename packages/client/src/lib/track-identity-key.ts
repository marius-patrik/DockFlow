import { foldKey } from './music-library-health-fold-key';
import { normalizeIsrc } from './normalize-isrc';

/** Identity key for restore dedupe: ISRC, else folded artist/title. */
export function trackIdentityKey(track: {
  title: string;
  artist: string;
  isrc?: string | null;
}): string {
  const isrc = normalizeIsrc(track.isrc);
  if (isrc) return `isrc:${isrc}`;
  return `meta:${foldKey(track.artist)}|${foldKey(track.title)}`;
}
