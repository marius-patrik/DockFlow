import { isLosslessFormat } from '@dockflow/lib/music-formats';
import type { BrowsingTrack } from './music-browsing-depth';

export function isLosslessTrack(track: BrowsingTrack): boolean {
  return isLosslessFormat(track.format);
}
