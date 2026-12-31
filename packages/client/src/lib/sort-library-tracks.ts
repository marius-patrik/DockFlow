import { foldLibraryText } from './fold-library-text';
import type { LibrarySort, LibraryTrackLike } from './music-library';
import { albumSortKey } from './music-library-album-sort-key';
import { artistSortKey } from './music-library-artist-sort-key';
import { createdMs } from './music-library-created-ms';
import { titleSortKey } from './music-library-title-sort-key';

export function sortLibraryTracks<T extends LibraryTrackLike>(tracks: T[], sort: LibrarySort): T[] {
  const byText = (a: string, b: string) => foldLibraryText(a).localeCompare(foldLibraryText(b));
  return [...tracks].sort((a, b) => {
    switch (sort) {
      case 'artist':
        return (
          byText(artistSortKey(a), artistSortKey(b)) ||
          byText(albumSortKey(a), albumSortKey(b)) ||
          byText(titleSortKey(a), titleSortKey(b))
        );
      case 'album':
        return (
          byText(albumSortKey(a), albumSortKey(b)) ||
          byText(artistSortKey(a), artistSortKey(b)) ||
          byText(titleSortKey(a), titleSortKey(b))
        );
      case 'duration':
        return (a.durationMs ?? 0) - (b.durationMs ?? 0) || byText(a.title, b.title);
      case 'year':
        return (
          (b.year ?? 0) - (a.year ?? 0) ||
          byText(a.album, b.album) ||
          (a.trackNo ?? 0) - (b.trackNo ?? 0)
        );
      case 'rating':
        return (b.rating ?? 0) - (a.rating ?? 0) || byText(a.title, b.title);
      case 'genre':
        return (
          byText(a.genre ?? '', b.genre ?? '') ||
          byText(a.artist, b.artist) ||
          byText(a.title, b.title)
        );
      case 'dateAdded':
        return createdMs(b) - createdMs(a) || byText(a.title, b.title);
      default:
        return (
          byText(titleSortKey(a), titleSortKey(b)) || byText(artistSortKey(a), artistSortKey(b))
        );
    }
  });
}
