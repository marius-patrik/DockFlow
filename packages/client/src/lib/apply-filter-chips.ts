import { isLosslessTrack } from './is-lossless-track';
import type { BrowsingTrack, FilterChip } from './music-browsing-depth';

export function applyFilterChips(
  tracks: BrowsingTrack[],
  chips: FilterChip[],
  decade: number | null = null,
): BrowsingTrack[] {
  return tracks.filter((track) => {
    for (const chip of chips) {
      if (chip === 'lossless' && !isLosslessTrack(track)) return false;
      if (chip === 'favourites' && !track.favourite) return false;
      if (chip === 'downloaded' && !(track.downloaded || track.residency !== 'remote'))
        return false;
      if (chip === 'explicit' && !track.explicit) return false;
      if (chip === 'clean' && track.explicit) return false;
    }
    if (decade !== null && Math.floor((track.year ?? 0) / 10) * 10 !== decade) return false;
    return true;
  });
}
