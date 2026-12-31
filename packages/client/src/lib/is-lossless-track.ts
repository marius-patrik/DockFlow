import { type BrowsingTrack, LOSSLESS_FORMATS } from './music-browsing-depth';

export function isLosslessTrack(track: BrowsingTrack): boolean {
  return LOSSLESS_FORMATS.has((track.format ?? '').toLowerCase().replace(/^\./, ''));
}
