import { foldLibraryText } from './fold-library-text';
import type { BrowsingTrack } from './music-browsing-depth';

export function topTracks(tracks: BrowsingTrack[], limit = 10): BrowsingTrack[] {
  return [...tracks]
    .sort(
      (a, b) =>
        (b.playCount ?? 0) - (a.playCount ?? 0) ||
        (b.rating ?? 0) - (a.rating ?? 0) ||
        Number(b.favourite) - Number(a.favourite) ||
        foldLibraryText(a.title).localeCompare(foldLibraryText(b.title)),
    )
    .slice(0, limit);
}
